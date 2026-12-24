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
import { GatewayResolver } from '../gateway/application/gateway-resolver.service.js';
import { BadGatewayException } from '@nestjs/common';
import { checkBalance } from './domain/refund.repository.js';
it('limits refunds to available funds and blocks uncertain outcomes', () => {
  expect(() =>
    checkBalance('1.00', '0.01', [{ amount: '0.99', status: 'processed' }]),
  ).not.toThrow();
  expect(() =>
    checkBalance('1.00', '0.02', [{ amount: '0.99', status: 'processed' }]),
  ).toThrow();
  for (const status of ['unknown', 'pending', 'submitting'] as const)
    expect(() =>
      checkBalance('10.00', '1', [{ amount: '1', status }]),
    ).toThrow();
  expect(() =>
    checkBalance('1', '1', [{ amount: '1', status: 'failed' }]),
  ).not.toThrow();
});

it('restricts refund writes, locks the payment and never resubmits a reserved key', async () => {
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const paymentId = '550e8400-e29b-41d4-a716-446655440001';
  const id = '550e8400-e29b-41d4-a716-446655440002';
  const key = 'test-only';
  const getMemberRole = vi.fn().mockResolvedValue(MerchantRole.ADMIN);
  const model = () => ({
    where: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    all: vi.fn(),
  });
  const Payment = model(),
    PaymentAttempt = model(),
    Refund = model(),
    SettlementItem = model();
  const orm = {
    public: {
      AuditLog: { create: vi.fn() },
      Payment,
      PaymentAttempt,
      Refund,
      SettlementItem,
    },
  };
  const db = { transaction: vi.fn(async (callback) => callback({ orm })), orm };
  const body = {
    paymentId,
    amount: '10.50',
    reason: 'Cancellation',
    idempotencyKey: 'key1',
  };
  const row = {
    ...body,
    id,
    merchantId,
    gateway: 'paystack',
    status: 'submitting',
    providerRefundId: null,
  };
  Payment.first.mockResolvedValue({
    status: 'success',
    paidAt: new Date(),
    currency: 'NGN',
    amount: '12.00',
    paymentGateway: 'paystack',
  });
  PaymentAttempt.first.mockResolvedValue({
    reference: 'attempt',
    providerReference: 'attempt',
  });
  Refund.all.mockResolvedValue([]);
  Refund.create.mockResolvedValue(row);
  Refund.update.mockImplementation((update) => ({ ...row, ...update }));
  const adapter = {
    validateRefund: vi.fn(),
    refund: vi
      .fn()
      .mockResolvedValue({ providerRefundId: 'remote', status: 'pending' }),
    refundStatus: vi
      .fn()
      .mockResolvedValue({ providerRefundId: 'remote', status: 'processed' }),
  };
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
    .useValue({ db })
    .overrideProvider(MerchantRepository)
    .useValue({ getMemberRole })
    .overrideProvider(GatewayResolver)
    .useValue({ resolve: () => adapter })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const path = '/merchants/' + merchantId + '/refunds';
    expect(
      createApiDocument(app).paths['/merchants/{merchantId}/refunds']?.post,
    ).toBeDefined();
    const auth =
      'Bearer ' + new JwtService({ secret: key }).sign({ sub: 'owner' });
    const api = request(app.getHttpServer());
    const post = (changes = {}) =>
      api
        .post(path)
        .set('Authorization', auth)
        .send({ ...body, ...changes });
    await api.post(path).send(body).expect(401);
    await post().expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    await post({ amount: '0.00' }).expect(400);
    await post({ gateway: 'monnify' }).expect(400);
    await post({ amount: '12.01' }).expect(409);
    SettlementItem.first.mockResolvedValueOnce({ id });
    await post().expect(409);
    expect(adapter.refund).not.toHaveBeenCalled();
    Refund.first.mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    const result = await post().expect(202);
    expect(result.body.data.status).toBe('pending');
    expect(Payment.where).toHaveBeenCalledWith({ merchantId, id: paymentId });
    expect(Payment.forUpdate).toHaveBeenCalledBefore(Refund.create);
    expect(Refund.create).toHaveBeenCalledBefore(adapter.refund);
    Refund.first.mockResolvedValue(result.body.data);
    await post().expect(202);
    await post({ amount: '1' }).expect(409);
    expect(adapter.refund).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
    const refreshed = await api
      .post(path + '/' + id + '/refresh')
      .set('Authorization', auth)
      .expect(200);
    expect(refreshed.body.data.status).toBe('processed');
    adapter.refund.mockRejectedValueOnce(new BadGatewayException());
    Refund.first.mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    const timeout = await post({ idempotencyKey: 'key2' }).expect(202);
    expect(timeout.body.data.status).toBe('unknown');
    expect(notify).toHaveBeenCalledExactlyOnceWith({
      kind: 'refund-email',
      merchantId,
      id,
      status: 'processed',
    });
  } finally {
    await app.close();
  }
});
