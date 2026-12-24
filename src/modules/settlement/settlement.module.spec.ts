import { SessionAccess } from '../auth/application/session-access.js';
import { TransactionMail } from '../../infrastructure/mail/transaction-mail.js';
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
import { SettlementRepository } from './domain/settlement.js';
import { ReconciliationRepository } from '../reconciliation/domain/reconciliation.js';
it('enforces read and write roles, validates batches and publishes all routes', async () => {
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const id = '550e8400-e29b-41d4-a716-446655440001';
  const base = '/merchants/' + merchantId;
  const key = 'test-key';
  const getMemberRole = vi.fn().mockResolvedValue(null);
  const settlements = {
    create: vi.fn().mockResolvedValue({ id }),
    list: vi.fn(),
    report: vi.fn().mockResolvedValue({
      batch: { id, status: 'reported_received' },
      changed: true,
    }),
  };
  const checks = { list: vi.fn() };
  const notify = vi.fn();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(TransactionMail)
    .useValue({ notify })
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(SessionAccess)
    .useValue({ valid: async () => true })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(MerchantRepository)
    .useValue({ getMemberRole })
    .overrideProvider(SettlementRepository)
    .useValue(settlements)
    .overrideProvider(ReconciliationRepository)
    .useValue(checks)
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const paths = createApiDocument(app).paths;
    for (const [path, method] of [
      ['reconciliations', 'get'],
      ['reconciliations/{paymentId}', 'post'],
      ['settlements', 'post'],
      ['settlements', 'get'],
      ['settlements/{id}', 'get'],
      ['settlements/{id}/receipt', 'patch'],
    ] as const) {
      expect(
        paths['/merchants/{merchantId}/' + path]?.[method]?.security,
      ).toEqual([{ bearer: [] }]);
    }
    const auth =
      'Bearer ' + new JwtService({ secret: key }).sign({ sub: 'actor' });
    const api = request(app.getHttpServer());
    const body = { reference: 'batch', feeAmount: '1.02', paymentIds: [id] };
    const batches = base + '/settlements';
    const post = (changes = {}) =>
      api
        .post(batches)
        .set('Authorization', auth)
        .send({ ...body, ...changes });
    await api.get(batches).expect(401);
    await api
      .post(base + '/reconciliations/' + id)
      .set('Authorization', auth)
      .expect(403);
    await post().expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.ADMIN);
    await api
      .get(base + '/reconciliations?outcome=mismatch')
      .set('Authorization', auth)
      .expect(200);
    expect(checks.list).toHaveBeenCalledWith(
      merchantId,
      expect.objectContaining({ outcome: 'mismatch' }),
    );
    await post().expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.FINANCE);
    await post({ paymentIds: [id, id] }).expect(400);
    await post({ feeAmount: '-1' }).expect(400);
    await post({ merchantId: id }).expect(400);
    await post().expect(201);
    expect(settlements.create).toHaveBeenCalledWith(merchantId, 'actor', body);
    await api
      .patch(batches + '/' + id + '/receipt')
      .set('Authorization', auth)
      .send({ receivedAmount: '10.50' })
      .expect(200);
    expect(notify).toHaveBeenCalledWith({
      kind: 'settlement-email',
      merchantId,
      id,
      status: 'pending',
    });
    expect(notify).toHaveBeenCalledWith({
      kind: 'settlement-email',
      merchantId,
      id,
      status: 'reported_received',
    });
    expect(settlements.report).toHaveBeenCalledWith(
      merchantId,
      'actor',
      id,
      '10.50',
    );
  } finally {
    await app.close();
  }
});
