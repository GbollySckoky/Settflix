import { SessionAccess } from '../auth/application/session-access.js';
import { TransactionMail } from '../../infrastructure/mail/transaction-mail.js';
import { BadGatewayException } from '@nestjs/common';
import { GatewayResolver } from '../gateway/application/gateway-resolver.service.js';
import { PaymentAttemptRepository } from './domain/repository/payment-attempt.repository.js';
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

it('authorizes guest payment initialization and handles retries including concurrent inserts', async () => {
  const canAcceptPayments = vi.fn().mockResolvedValue(true);
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const body = {
    customerId: '550e8400-e29b-41d4-a716-446655440001',
    amount: '10',
    currency: 'NGN',
    paymentGateway: 'paystack',
    paymentMethod: 'card',
    reference: 'ref',
    idempotencyKey: 'key',
  };
  const row = {
    ...body,
    merchantId,
    id: 'p',
    amount: '10.00',
    metadata: {},
    PaymentMethod: 'card',
    status: 'created',
  };
  const getMemberRole = vi.fn().mockResolvedValue(MerchantRole.VIEWER);
  const MerchantProvider = {
    all: vi.fn(),
    orderBy: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    first: vi.fn(),
  };
  const Customer = {
    create: vi.fn(),
    where: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
  };
  const Payment = {
    where: vi.fn().mockReturnThis(),
    first: vi.fn(),
    create: vi.fn().mockResolvedValue(row),
  };
  const orm = {
    public: {
      MerchantProvider,
      Customer,
      Payment,
      AuditLog: { create: vi.fn() },
    },
  };
  const db = { orm, transaction: vi.fn(async (fn) => fn({ orm })) };
  const attempt = {
    reference: 'attempt-ref',
    id: 'a',
    paymentId: 'p',
    merchantProviderId: 'provider',
    paymentGateway: 'paystack',
    status: 'pending',
    checkoutUrl: 'https://checkout.paystack.com/test',
  };
  const attempts = {
    getPaymentAttempts: vi.fn(),
    createPaymentAttempt: vi.fn().mockResolvedValue(attempt),
    getLatestPaymentAttempt: vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(attempt),
    recordGatewayResult: vi.fn().mockResolvedValue(true),
  };
  const gateway = {
    validate: vi.fn(),
    initialize: vi.fn().mockResolvedValue({
      checkoutUrl: attempt.checkoutUrl,
      providerReference: attempt.reference,
    }),
    verify: vi.fn(),
  };
  const key = 'test-only';
  const notify = vi.fn();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GatewayResolver)
    .useValue({ resolve: () => gateway })
    .overrideProvider(PaymentAttemptRepository)
    .useValue(attempts)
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
    .useValue({ getMemberRole, canAcceptPayments })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const route = '/merchants/{merchantId}/payments/initialize';
    expect(createApiDocument(app).paths[route]?.post).toBeDefined();
    const path = route.replace('{merchantId}', merchantId);
    const api = request(app.getHttpServer());
    const auth =
      'Bearer ' +
      new JwtService({ secret: key }).sign({ sub: 'caller', role: 'OWNER' });

    const base = path.replace('/initialize', '');
    const { customerId, paymentGateway, paymentMethod, ...order } = body;
    const issue = (changes = {}) =>
      api
        .post(base + '/checkout-sessions')
        .set('Authorization', auth)
        .send({ ...order, ...changes });
    await api
      .post(base + '/checkout-sessions')
      .send(order)
      .expect(401);
    await issue().expect(403);
    await api.get(base).expect(401);
    await api.get(base).set('Authorization', auth).expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    canAcceptPayments.mockResolvedValue(false);
    await issue().expect(403);
    for (const route of ['/initialize', '/retry'])
      await api
        .post(base + route)
        .send({})
        .expect(403);
    expect(canAcceptPayments).toHaveBeenCalledWith(merchantId);
    canAcceptPayments.mockResolvedValue(true);
    await issue({ customerId }).expect(400);
    const customer = {
      email: 'Sam@Example.com',
      firstName: 'Sam',
      lastName: 'Lee',
      phone: '08012345678',
    };
    await issue({ customer }).expect(400);
    const session = await issue().expect(201);
    const checkoutToken = session.body.data.checkoutToken;
    expect(Customer.where).not.toHaveBeenCalled();
    const guest = { checkoutToken, paymentGateway, paymentMethod, customer };
    const post = (changes = {}) =>
      api.post(path).send({ ...guest, ...changes });
    getMemberRole.mockClear();
    await post({ amount: '1' }).expect(400);
    await post({ customerId: merchantId }).expect(400);
    await post({ checkoutToken: auth.slice(7) }).expect(401);
    await api
      .post(path.replace(merchantId, body.customerId))
      .send(guest)
      .expect(401);
    expect(Payment.where).not.toHaveBeenCalled();
    MerchantProvider.first.mockResolvedValue({
      id: 'provider',
      provider: 'paystack',
      isActive: true,
      isVerified: false,
    });
    await post().expect(409);
    expect(MerchantProvider.where).toHaveBeenCalledWith({
      merchantId,
      provider: 'paystack',
    });
    MerchantProvider.first.mockResolvedValue({
      id: 'provider',
      provider: 'paystack',
      isActive: true,
      isVerified: true,
    });
    await post({ customer: null }).expect(400);
    await post({ customer: { ...customer, email: 'bad' } }).expect(400);
    await post({ customer: { ...customer, merchantId } }).expect(400);
    expect(Customer.create).not.toHaveBeenCalled();
    const saved = {
      ...customer,
      email: 'sam@example.com',
      merchantId,
      id: customerId,
    };
    Customer.first.mockResolvedValueOnce(null).mockResolvedValue(saved);
    Customer.create.mockResolvedValue(saved);
    const result = await post().expect(201);
    expect(Customer.create).toHaveBeenCalledWith({
      ...customer,
      email: 'sam@example.com',
      merchantId,
    });
    expect(Customer.where).toHaveBeenCalledWith({
      merchantId,
      email: 'sam@example.com',
    });
    expect(gateway.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'sam@example.com', name: 'Sam Lee' }),
    );

    expect(Customer.where).toHaveBeenCalledWith({
      merchantId,
      id: body.customerId,
    });

    expect(result.body.data).toMatchObject({
      reference: body.reference,
      status: 'pending',
      checkoutUrl: attempt.checkoutUrl,
      paymentMethod: 'card',
    });
    expect(result.body.data).not.toHaveProperty('idempotencyKey');
    const status = () => api.post(base + '/status').send({ checkoutToken });
    await status().expect(404);
    Payment.first.mockResolvedValueOnce({ ...row, reference: 'other' });
    await status().expect(404);
    Payment.first.mockResolvedValue(row);
    expect((await status().expect(200)).body.data).toEqual({
      status: 'created',
      reference: body.reference,
    });
    await post().expect(201);
    Customer.first.mockResolvedValueOnce(null);
    await post({
      customer: { ...customer, email: 'other@example.com' },
    }).expect(409);
    expect(Customer.create).toHaveBeenCalledTimes(1);
    expect(gateway.initialize).toHaveBeenCalledTimes(1);
    expect(attempts.createPaymentAttempt).toHaveBeenCalledWith(
      merchantId,
      expect.objectContaining({
        merchantProviderId: 'provider',
        paymentId: 'p',
      }),
    );
    const verify = () => api.post(base + '/verify').send({ checkoutToken });
    const success = {
      status: 'success',
      minorAmount: 1000,
      currency: 'NGN',
      reference: attempt.reference,
      providerReference: 'remote',
    };
    for (const mismatch of [
      { minorAmount: 999 },
      { currency: 'USD' },
      { reference: 'wrong' },
    ]) {
      gateway.verify.mockResolvedValueOnce({ ...success, ...mismatch });
      await verify().expect(409);
    }
    gateway.verify.mockResolvedValueOnce({ status: 'pending' });
    await verify().expect(200);
    expect(notify).not.toHaveBeenCalled();
    expect(attempts.recordGatewayResult).toHaveBeenCalledTimes(1);
    gateway.verify.mockResolvedValueOnce(success);
    await verify().expect(200);
    expect(attempts.recordGatewayResult).toHaveBeenLastCalledWith(merchantId, {
      attemptId: 'a',
      paymentId: 'p',
      status: 'success',
      providerReference: 'remote',
    });
    expect(notify).toHaveBeenCalledExactlyOnceWith({
      kind: 'payment-email',
      merchantId,
      id: 'a',
      status: 'success',
    });
    attempts.recordGatewayResult.mockResolvedValueOnce(false);
    gateway.verify.mockResolvedValueOnce(success);
    await verify().expect(200);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(getMemberRole).not.toHaveBeenCalled();
    expect(Payment.create).toHaveBeenCalledWith({
      ...order,
      customerId,
      metadata: {},
      merchantId,
      paymentGateway,
      PaymentMethod: paymentMethod,
    });
    const changed = await issue({ amount: '11' }).expect(201);
    await post({ checkoutToken: changed.body.data.checkoutToken }).expect(409);
    await post({ paymentGateway: 'monnify' }).expect(409);
    await api
      .get(base + '/' + body.customerId)
      .set('Authorization', auth)
      .expect(200);
    expect(Payment.where).toHaveBeenCalledWith({
      merchantId,
      id: body.customerId,
    });

    expect(Payment.create).toHaveBeenCalledTimes(1);
    Payment.first.mockResolvedValueOnce(null);
    Payment.create.mockRejectedValue({ sqlState: '23505' });
    await post().expect(201);
    expect(Payment.where).toHaveBeenCalledWith({
      merchantId,
      idempotencyKey: 'key',
    });
    Payment.first.mockResolvedValue(null);
    await post().expect(409);
    Payment.first.mockResolvedValue(row);
    attempts.getLatestPaymentAttempt
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...attempt, checkoutUrl: null });
    gateway.initialize.mockRejectedValueOnce(
      new BadGatewayException('Gateway timeout'),
    );
    await post().expect(502);
    await post().expect(409);
    expect(gateway.initialize).toHaveBeenCalledTimes(2);

    const retry = () =>
      api.post(base + '/retry').send({ ...guest, paymentGateway: undefined });
    await retry().expect(409);
    Payment.first.mockResolvedValue({ ...row, status: 'failed' });
    const failed = { ...attempt, status: 'failed', attemptNumber: 1 };
    attempts.getLatestPaymentAttempt.mockResolvedValue(failed);
    attempts.getPaymentAttempts.mockResolvedValue({ data: [failed] });
    MerchantProvider.all.mockResolvedValue([
      {
        provider: 'paystack',
        id: 'provider',
        isActive: true,
        isVerified: true,
      },
      {
        provider: 'flutterwave',
        id: 'second',
        isActive: true,
        isVerified: true,
      },
    ]);
    const retried = await retry().expect(201);
    expect(retried.body.data.paymentGateway).toBe('flutterwave');
    expect(attempts.createPaymentAttempt).toHaveBeenLastCalledWith(
      merchantId,
      expect.objectContaining({
        paymentGateway: 'flutterwave',
        merchantProviderId: 'second',
        attemptNumber: 2,
      }),
    );
  } finally {
    await app.close();
  }
});
