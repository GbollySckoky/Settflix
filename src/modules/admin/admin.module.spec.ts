import { HealthService } from '../health/domain/health.service.js';
import { WebhookMonitor } from './application/webhook-monitor.js';
import { DashboardStore } from '../../infrastructure/database/dashboard-store.js';
import { StaffStore } from './infrastructure/staff-store.js';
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
  const store = {
    pending: vi.fn().mockResolvedValue([]),
    list: vi.fn().mockResolvedValue([]),
    invite: vi.fn().mockResolvedValue({ id: merchant }),
    change: vi.fn().mockResolvedValue({ id: merchant }),
    revoke: vi.fn().mockResolvedValue({ id: merchant }),
  };
  const sendStaffInvite = vi.fn();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(config)
    .overrideProvider(DashboardStore)
    .useValue({
      detail: vi.fn(),
      customers: vi.fn(),
      unreconciled: vi.fn(),
      payment: vi.fn(),
      metrics: vi.fn(),
      providers: vi.fn(),
      attempts: vi.fn(),
      ledger: vi.fn(),
      routing: vi.fn(),
      priority: vi.fn(),
      setSuspended: vi.fn(),
    })
    .overrideProvider(HealthService)
    .useValue({
      checkHealth: async () => ({
        status: 'unhealthy',
        services: { redis: 'down' },
      }),
    })
    .overrideProvider(WebhookMonitor)
    .useValue({ jobs: vi.fn(), retry: vi.fn() })
    .overrideProvider(StaffStore)
    .useValue(store)
    .overrideProvider(MailService)
    .useValue({ sendStaffInvite })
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
    const staff = {
      ...account,
      role: 'ADMIN',
      isActive: true,
      updatedAt: new Date(1000),
    };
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
    models.PlatformAdmin.first
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...staff, emailVerified: false })
      .mockResolvedValueOnce({ ...staff, isActive: false })
      .mockResolvedValueOnce({ ...staff, passwordHash: null });
    for (let attempt = 0; attempt < 4; attempt++) await login().expect(401);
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
      adminId: id,
      email: credentials.email,
      role: 'ADMIN',
    });
    expect(User.first).not.toHaveBeenCalled();
    await get('staff').expect(403);
    await api
      .post('/admin/auth/invite')
      .set('Authorization', token)
      .send({})
      .expect(403);
    await api
      .post('/admin/auth/accept-invite')
      .send({
        token: 'a'.repeat(64),
        password: 'testing1234567',
        role: 'SUPER_ADMIN',
      })
      .expect(400);
    models.PlatformAdmin.first.mockResolvedValueOnce({
      ...staff,
      updatedAt: new Date(2000),
    });
    await get('auth/me').expect(403);
    models.PlatformAdmin.first.mockResolvedValue(null);
    User.first.mockClear();
    User.select.mockClear();
    const doc = createApiDocument(app);
    expect(doc.paths['/admin/auth/login']?.post).toBeDefined();
    expect(doc.paths['/admin/auth/me']?.get?.security).toEqual([
      { adminBearer: [] },
    ]);
    for (const prefix of ['/auth', '/admin/auth']) {
      await api
        .post(prefix + '/forgot-password')
        .send({ email: 'bad' })
        .expect(400);
      await api
        .post(prefix + '/reset-password')
        .send({ token: 'bad', password: 'weak' })
        .expect(400);
    }
    expect(doc.paths['/health/details']?.get?.security).toEqual([
      { adminBearer: [] },
    ]);
    await api.get('/health/details').expect(401);
    await api
      .get('/health/details')
      .set('Authorization', merchantToken)
      .expect(401);
    const invitation = {
      email: 'STAFF@example.org',
      firstName: 'Sam',
      lastName: 'Test',
      role: 'FINANCE',
    };
    for (const role of ['ADMIN', 'SUPPORT', 'FINANCE', 'SUPER_ADMIN']) {
      models.PlatformAdmin.first.mockResolvedValue({ ...staff, role });
      const allowed = role === 'SUPER_ADMIN';
      await api
        .get('/health/details')
        .set('Authorization', token)
        .expect(allowed || role === 'ADMIN' ? 200 : 403);
      await get('staff').expect(allowed ? 200 : 403);
      await get('auth/invitations').expect(allowed ? 200 : 403);
      await api
        .post('/admin/auth/invite')
        .set('Authorization', token)
        .send(invitation)
        .expect(allowed ? 201 : 403);
      for (const path of [
        'staff/' + merchant + '/role',
        'staff/' + merchant + '/deactivate',
        'staff/' + merchant + '/reactivate',
        'auth/invitations/' + merchant + '/revoke',
      ]) {
        await api
          .patch('/admin/' + path)
          .set('Authorization', token)
          .send(path.endsWith('role') ? { role: 'ADMIN' } : {})
          .expect(allowed ? 200 : 403);
      }
    }
    expect(sendStaffInvite).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        email: 'staff@example.org',
        token: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(store.change).toHaveBeenCalledTimes(3);
    models.PlatformAdmin.first.mockResolvedValue(null);
    User.first.mockClear();
    User.select.mockClear();
    const routes = Object.entries(doc.paths).filter(
      ([path]) =>
        path.startsWith('/admin/') &&
        !path.startsWith('/admin/auth/') &&
        !path.startsWith('/admin/staff'),
    );
    const paths = routes.filter(([, ops]) => ops.get);
    expect(paths).toHaveLength(29);
    expect(routes).toHaveLength(35);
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
      .mockResolvedValue({ ...staff });
    await api.get('/admin/users').set('Authorization', token).expect(403);
    expect(User.first).not.toHaveBeenCalled();
    models.PlatformAdmin.first.mockResolvedValueOnce({
      ...staff,
      emailVerified: false,
    });
    User.first.mockResolvedValue(account);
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
        'isSuspended',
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
      id,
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
      models.PlatformAdmin.first.mockResolvedValue({ ...staff, role });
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
      for (const action of changes)
        await api
          .patch('/admin/users/' + merchant + '/' + action)
          .set('Authorization', token)
          .expect(['SUPER_ADMIN', 'ADMIN'].includes(role) ? 200 : 403);
      await api
        .patch('/admin/merchants/' + merchant + '/routing/' + id)
        .send({ priority: 20 })
        .set('Authorization', token)
        .expect(['SUPER_ADMIN', 'ADMIN'].includes(role) ? 200 : 403);
      await api
        .post('/admin/webhooks/job/retry')
        .set('Authorization', token)
        .expect(['SUPER_ADMIN', 'ADMIN'].includes(role) ? 201 : 403);
      for (const [path] of paths) {
        const resource = path.split('/')[2];
        const allowed =
          role === 'ADMIN' ||
          role === 'SUPER_ADMIN' ||
          (role === 'FINANCE' &&
            !['users', 'customers', 'webhooks', 'audit-logs'].includes(
              resource,
            )) ||
          (role === 'SUPPORT' &&
            ![
              'analytics',
              'ledger',
              'unreconciled-payments',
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
