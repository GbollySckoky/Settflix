import { SessionAccess } from '../auth/application/session-access.js';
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
import { MerchantRole } from '../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../merchant/domain/repository/merchant.repository.js';
import { AppModule } from '../../app.module.js';
import { appendAudit } from './infrastructure/append-audit.js';
it('only serializes approved fields and propagates audit write errors to the transaction', async () => {
  const create = vi.fn();
  const tx = {
    orm: { public: { AuditLog: { create } } },
  } as unknown as Parameters<typeof appendAudit>[0];
  const entry = {
    merchantId: 'merchant',
    action: 'payment.status',
    actorType: 'gateway',
    resourceId: 'p',
    previous: 'pending',
    current: 'success',
  } as const;
  const input = {
    ...entry,
    token: 'private',
    email: 'other@example.com',
    metadata: { key: 'secret' },
  };
  await appendAudit(tx, input);
  expect(create).toHaveBeenCalledExactlyOnceWith({ ...entry, actorId: null });
  create.mockRejectedValueOnce(new Error('write failed'));
  await expect(appendAudit(tx, input)).rejects.toThrow('write failed');
});

it('only lets the owner read scoped, filtered audit records and exposes no write routes', async () => {
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const id = '550e8400-e29b-41d4-a716-446655440001';
  const key = 'test-only';
  const getMemberRole = vi.fn().mockResolvedValue(null);
  const AuditLog = {
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([{ id, merchantId }]),
    first: vi.fn().mockResolvedValue(null),
    aggregate: vi.fn().mockResolvedValue({ total: 3 }),
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(SessionAccess)
    .useValue({ valid: async () => true })
    .overrideProvider(PrismaService)
    .useValue({ db: { orm: { public: { AuditLog } } } })
    .overrideProvider(MerchantRepository)
    .useValue({ getMemberRole })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const paths = createApiDocument(app).paths;
    const base = '/merchants/{merchantId}/audit-logs';
    for (const path of [base, base + '/{id}']) {
      expect(Object.keys(paths[path])).toEqual(['get']);
      expect(paths[path]?.get?.security).toEqual([{ bearer: [] }]);
    }
    const path = base.replace('{merchantId}', merchantId);
    const auth =
      'Bearer ' +
      new JwtService({ secret: key }).sign({ sub: 'caller', role: 'OWNER' });
    const api = request(app.getHttpServer());
    await api.get(path).expect(401);
    for (const role of [
      null,
      MerchantRole.ADMIN,
      MerchantRole.FINANCE,
      MerchantRole.DEVELOPER,
      MerchantRole.VIEWER,
    ]) {
      getMemberRole.mockResolvedValue(role);
      await api.get(path).set('Authorization', auth).expect(403);
      await api
        .get(path + '/' + id)
        .set('Authorization', auth)
        .expect(403);
    }
    expect(AuditLog.where).not.toHaveBeenCalled();
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    await api
      .get(path)
      .set('Authorization', auth)
      .query({ action: 'invalid' })
      .expect(400);
    await api
      .get(path)
      .set('Authorization', auth)
      .query({ from: '2026-12-12', to: '2026-10-01' })
      .expect(400);
    const result = await api
      .get(path)
      .set('Authorization', auth)
      .query({
        page: 2,
        limit: 2,
        action: 'refund.requested',
        actorId: id,
        resourceId: id,
      })
      .expect(200);
    expect(result.body.pagination.total).toBe(3);
    expect(AuditLog.offset).toHaveBeenCalledWith(2);
    expect(getMemberRole).toHaveBeenCalledWith('caller', merchantId);
    for (const filter of [
      { merchantId },
      { action: 'refund.requested' },
      { actorId: id },
      { resourceId: id },
    ])
      expect(AuditLog.where).toHaveBeenCalledWith(filter);
    await api
      .get(path + '/' + id)
      .set('Authorization', auth)
      .expect(404);
    expect(AuditLog.where).toHaveBeenCalledWith({ merchantId, id });
    await api.post(path).set('Authorization', auth).send({}).expect(404);
  } finally {
    await app.close();
  }
});
