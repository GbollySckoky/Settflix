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
  });
  const User = collection(),
    Merchant = collection(),
    Payment = collection();
  const models = {
    PlatformAdmin: collection(),
    User,
    Merchant,
    Payment,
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
    .useValue({ db: { orm: { public: models } } })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const api = request(app.getHttpServer());
    const jwt = new JwtService({ secret: key });
    const token = (sub: string) => 'Bearer ' + jwt.sign({ sub, role: 'ADMIN' });
    const get = (path: string) =>
      api.get('/admin/' + path).set('Authorization', token(id));
    const paths = Object.entries(createApiDocument(app).paths).filter(
      ([path]) => path.startsWith('/admin/'),
    );
    expect(paths).toHaveLength(11);
    for (const [path, methods] of paths) {
      expect(Object.keys(methods)).toEqual(['get']);
      await api.get(path.replace('{id}', merchant)).expect(401);
    }
    await get('users').expect(403);
    models.PlatformAdmin.first
      .mockResolvedValueOnce({ role: 'SUPER_ADMIN', isActive: false })
      .mockResolvedValue({ role: 'ADMIN', isActive: true });
    await api
      .get('/admin/users')
      .set('Authorization', token(merchant))
      .expect(403);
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
    for (const role of [
      'SUPER_ADMIN',
      'ADMIN',
      'FINANCE',
      'SUPPORT',
      'OWNER',
    ]) {
      models.PlatformAdmin.first.mockResolvedValue({ role, isActive: true });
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
  } finally {
    await app.close();
  }
});
