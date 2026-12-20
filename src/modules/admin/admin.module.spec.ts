import { hash } from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { it, expect, vi } from 'vitest';
import { ResponseInterceptor } from '../../common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from '../../common/presentation/pipe/validation.pipe.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { createApiDocument } from '../../swagger.js';
import { AppModule } from '../../app.module.js';

function collection() {
  return {
    create: vi.fn(),
    updateAll: vi.fn().mockResolvedValue([{}]),
    where: vi.fn().mockReturnThis(),
    whereUnique: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    first: vi.fn(),
    all: vi.fn().mockResolvedValue([]),
    aggregate: vi.fn().mockResolvedValue({ total: 4 }),
  };
}
it('restricts all dashboard reads to verified staff and scopes merchant transactions', async () => {
  const id = '550e8400-e29b-41d4-a716-446655440000';
  const merchant = '550e8400-e29b-41d4-a716-446655440001';
  const key = 'admin-test';
  const config = new ConfigService({
    JWT_SECRET_KEY: key,
    ADMIN_JWT_SECRET_KEY: 'staff-test-key-'.repeat(4),
  });
  const User = collection(),
    Merchant = collection(),
    Payment = collection();
  const models = {
    PlatformAdmin: collection(),
    User,
    Merchant,
    Payment,
    MerchantMember: collection(),
    Refund: collection(),
    Settlement: collection(),
    Reconciliation: collection(),
    AuditLog: collection(),
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(config)
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(PrismaService)
    .useValue({
      db: {
        transaction: (run: (tx: unknown) => unknown) =>
          run({ orm: { public: models } }),
        orm: { public: models },
      },
    })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const api = request(app.getHttpServer());
    const jwt = new JwtService({ secret: key });
    const credentials = { email: 'staff@example.com', password: 'test-pass' };
    const login = () => api.post('/admin/auth/login').send(credentials);
    const account = {
      id,
      email: credentials.email,
      passwordHash: await hash(credentials.password, 4),
      emailVerified: true,
    };
    const staff = { role: 'ADMIN', isActive: true };
    User.first.mockResolvedValue(account);
    models.PlatformAdmin.first.mockResolvedValue(staff);
    const merchantToken =
      'Bearer ' + jwt.sign({ sub: id, role: 'SUPER_ADMIN' });
    await api
      .get('/admin/users')
      .set('Authorization', merchantToken)
      .expect(401);
    await api
      .post('/admin/auth/login')
      .send({ ...credentials, password: 'wrong' })
      .expect(401);
    await api
      .post('/admin/auth/login')
      .send({ ...credentials, role: 'SUPER_ADMIN' })
      .expect(400);
    User.first
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...account, emailVerified: false });
    await login().expect(401);
    await login().expect(401);
    models.PlatformAdmin.first
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...staff, isActive: false });
    await login().expect(401);
    await login().expect(401);
    const { body } = await login()
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(body.data).toMatchObject({ role: 'ADMIN', expiresIn: 900 });
    const token = 'Bearer ' + body.data.access_token;
    await api.get('/merchants').set('Authorization', token).expect(401);
    const get = (path: string) =>
      api.get('/admin/' + path).set('Authorization', token);
    const me = await get('auth/me').expect(200);
    expect(me.body.data).toEqual({
      userId: id,
      email: credentials.email,
      role: 'ADMIN',
    });
    models.PlatformAdmin.first.mockResolvedValue(null);
    User.first.mockClear();
    User.select.mockClear();
    const doc = createApiDocument(app);
    expect(doc.paths['/admin/auth/login']?.post).toBeDefined();
    expect(doc.paths['/admin/auth/me']?.get?.security).toEqual([
      { adminBearer: [] },
    ]);
    const routes = Object.entries(doc.paths).filter(
      ([path]) =>
        path.startsWith('/admin/') && !path.startsWith('/admin/auth/'),
    );
    const paths = routes.filter(([, ops]) => ops.get);
    expect(paths).toHaveLength(12);
    expect(routes).toHaveLength(14);
    const changes = ['suspend', 'reactivate'];
    for (const action of changes) {
      expect(
        routes.find(([path]) => path === '/admin/merchants/{id}/' + action)?.[1]
          .patch,
      ).toBeDefined();
      await api
        .patch('/admin/merchants/' + merchant + '/' + action)
        .expect(401);
    }

    for (const [path, methods] of paths) {
      expect(Object.keys(methods)).toEqual(['get']);
      await api.get(path.replace('{id}', merchant)).expect(401);
    }
    await get('users').expect(403);
    models.PlatformAdmin.first
      .mockResolvedValueOnce({ role: 'SUPER_ADMIN', isActive: false })
      .mockResolvedValue({ role: 'ADMIN', isActive: true });
    await api.get('/admin/users').set('Authorization', token).expect(403);
    expect(User.first).not.toHaveBeenCalled();
    User.first
      .mockResolvedValueOnce({ emailVerified: false })
      .mockResolvedValue({ id, emailVerified: true });
    await get('users').expect(403);
    await get('users?page=2&limit=3&search=abc')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(User.offset).toHaveBeenCalledWith(3);
    for (const fields of User.select.mock.calls)
      expect(fields).toEqual([
        'id',
        'firstName',
        'lastName',
        'email',
        'emailVerified',
        'createdAt',
      ]);
    await get('transactions?status=invalid').expect(400);
    await get('refunds?from=2026-02-01&to=2026-01-01').expect(400);
    const scoped = 'merchants/' + merchant + '/transactions';
    await get(scoped).expect(404);
    Merchant.first.mockResolvedValue({ id: merchant });
    await get(scoped + '?merchantId=' + id).expect(400);
    await get(scoped + '?status=failed').expect(200);
    expect(Payment.where).toHaveBeenCalledWith({ merchantId: merchant });
    expect(Payment.where).toHaveBeenCalledWith({ status: 'failed' });
    await get('reconciliations?outcome=pending').expect(200);
    expect(models.Reconciliation.where).toHaveBeenCalledWith({
      outcome: 'pending',
    });
    await get('reconciliations?outcome=bad').expect(400);
    expect(models.PlatformAdmin.whereUnique).toHaveBeenCalledWith({
      userId: id,
    });
    await get('merchants?status=SUSPENDED').expect(200);
    expect(Merchant.where).toHaveBeenCalledWith({ status: 'SUSPENDED' });
    await get('merchants?status=invalid').expect(400);
    const patch = (action: string) =>
      api
        .patch('/admin/merchants/' + merchant + '/' + action)
        .set('Authorization', token);
    Merchant.updateAll.mockResolvedValueOnce([]);
    await patch('suspend').expect(409);
    expect(models.AuditLog.create).not.toHaveBeenCalled();
    for (const role of [
      'SUPER_ADMIN',
      'ADMIN',
      'FINANCE',
      'SUPPORT',
      'OWNER',
    ]) {
      models.PlatformAdmin.first.mockResolvedValue({ role, isActive: true });
      for (const action of changes) {
        const allowed = role === 'ADMIN' || role === 'SUPER_ADMIN';
        const status = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
        Merchant.first.mockResolvedValue({ id: merchant, status });
        await patch(action).expect(allowed ? 200 : 403);
        if (allowed) {
          expect(Merchant.where).toHaveBeenCalledWith({
            id: merchant,
            status: status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
          });
          expect(models.AuditLog.create).toHaveBeenLastCalledWith(
            expect.objectContaining({
              actorId: id,
              merchantId: merchant,
              current: status,
            }),
          );
        }
      }
      for (const [path] of paths) {
        const resource = path.split('/')[2];
        const allowed =
          role === 'ADMIN' ||
          role === 'SUPER_ADMIN' ||
          (role === 'FINANCE' && !['users', 'audit-logs'].includes(resource)) ||
          (role === 'SUPPORT' &&
            ![
              'analytics',
              'settlements',
              'reconciliations',
              'audit-logs',
            ].includes(resource));
        await get(
          path.slice('/admin/'.length).replace('{id}', merchant),
        ).expect(allowed ? 200 : 403);
      }
    }
    expect(models.AuditLog.create).toHaveBeenCalledTimes(4);
    expect(models.MerchantMember.where).toHaveBeenCalledWith({
      merchantId: merchant,
    });
  } finally {
    await app.close();
  }
});
