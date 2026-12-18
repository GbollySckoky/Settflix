import { TransactionMail } from '../../infrastructure/mail/transaction-mail.js';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { it, expect, vi } from 'vitest';
import { WebhookModule } from './webhook.module.js';
import { WebhookSignature } from './infrastructure/webhook-signature.js';
import { ReceiveWebhook } from './application/receive-webhook.js';
import { ProcessWebhook } from './application/process-webhook.js';
import { PaymentGateway } from '../payment/domain/enum/payment-gateway.js';
import { GatewayResolver } from '../gateway/application/gateway-resolver.service.js';
import { PaymentAttemptRepository } from '../payment/domain/repository/payment-attempt.repository.js';
import { PaymentRepository } from '../payment/domain/repository/payment.repository.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { createApiDocument } from '../../swagger.js';
import type { Queue } from 'bullmq';
import type { PaymentEvent } from './domain/payment-event.js';

const config = new ConfigService({
  JWT_SECRET_KEY: 'test',
  PAYSTACK_WEBHOOK_SECRET: 'whsec_test',
  FLUTTERWAVE_WEBHOOK_SECRET: 'flutter',
  FLUTTERWAVE_WEBHOOK_MODE: 'verif-hash',
  MONNIFY_SECRET_KEY: 'mon',
});
const sign = (body: string, key: string) =>
  createHmac('sha512', key).update(body).digest('hex');
const paystackBody =
  '{ "event": "charge.success", "data":{"reference":"attempt","merchantId":"fake"} }';
function header(time = Math.floor(Date.now() / 1000)) {
  return (
    't=' +
    time +
    ',v1=whk_old:bad,v1=whk_new:' +
    sign(time + '.' + paystackBody, 'whsec_test')
  );
}

it('authenticates raw callbacks and verifies stored payments independently of the browser', async () => {
  const target = { merchantId: 'merchant', paymentId: 'p' };
  const attempts = {
    findWebhookTarget: vi.fn().mockResolvedValue(target),
    getLatestPaymentAttempt: vi.fn(),
    recordGatewayResult: vi.fn().mockResolvedValue(true),
  };
  const payments = { getTransactionDetails: vi.fn() };
  const verify = vi.fn();
  const notify = vi.fn();
  const module = await Test.createTestingModule({
    imports: [WebhookModule.register('')],
  })
    .overrideProvider(ConfigService)
    .useValue(config)
    .overrideProvider(TransactionMail)
    .useValue({ notify })
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(PaymentAttemptRepository)
    .useValue(attempts)
    .overrideProvider(PaymentRepository)
    .useValue(payments)
    .overrideProvider(GatewayResolver)
    .useValue({ resolve: () => ({ verify }) })
    .compile();
  const app = module.createNestApplication({ rawBody: true });
  try {
    await app.init();
    const paths = createApiDocument(app).paths;
    const api = request(app.getHttpServer());
    const post = (gateway: string, key: string, value: string, body: string) =>
      api
        .post('/webhooks/' + gateway)
        .type('json')
        .set(key, value)
        .send(body);
    const pay = (signature = header(), body = paystackBody) =>
      post('paystack', 'paystack-signature', signature, body);
    await pay(header(), paystackBody + ' ').expect(401);
    await pay(header(Math.floor(Date.now() / 1000) - 310)).expect(401);
    await post('flutterwave', 'verif-hash', 'bad', '{}').expect(401);
    await post('monnify', 'monnify-signature', 'bad', '{}').expect(401);
    await post(
      'flutterwave',
      'verif-hash',
      'flutter',
      '{"event":"transfer.completed"}',
    ).expect(200);
    await post(
      'flutterwave',
      'verif-hash',
      'flutter',
      '{"event":"charge.completed","data":{}}',
    ).expect(400);
    expect(attempts.findWebhookTarget).not.toHaveBeenCalled();
    const mon = JSON.stringify({
      eventType: 'SUCCESSFUL_TRANSACTION',
      eventData: { paymentReference: 'attempt', transactionReference: 'M|1' },
    });
    const success = {
      status: 'success',
      currency: 'NGN',
      reference: 'attempt',
      minorAmount: 1500,
      providerReference: 'remote',
    };
    for (const gateway of ['flutterwave', 'monnify', 'paystack']) {
      expect(paths['/webhooks/' + gateway]?.post).toBeDefined();
      const payment = {
        merchantId: 'merchant',
        id: 'p',
        status: 'pending',
        reference: 'order',
        currency: 'NGN',
        amount: '15.00',
        paymentGateway: gateway,
      };
      payments.getTransactionDetails.mockResolvedValue(payment);
      attempts.getLatestPaymentAttempt.mockResolvedValue({
        id: 'a',
        reference: 'attempt',
        paymentGateway: gateway,
        providerReference: null,
      });
      verify.mockResolvedValue(success);
      const send = () =>
        gateway === 'paystack'
          ? pay()
          : gateway === 'monnify'
            ? post(gateway, 'monnify-signature', sign(mon, 'mon'), mon)
            : post(
                gateway,
                'verif-hash',
                'flutter',
                '{"event":"charge.completed","data":{"tx_ref":"attempt"}}',
              );
      await send().expect(200);
      expect(attempts.findWebhookTarget).toHaveBeenLastCalledWith(
        gateway,
        'attempt',
      );
      expect(payments.getTransactionDetails).toHaveBeenLastCalledWith(
        'merchant',
        'p',
      );
      expect(verify).toHaveBeenLastCalledWith({
        reference: 'attempt',
        providerReference: gateway === 'monnify' ? 'M|1' : null,
      });
      expect(attempts.recordGatewayResult).toHaveBeenLastCalledWith(
        'merchant',
        expect.objectContaining({
          attemptId: 'a',
          paymentId: 'p',
          status: 'success',
        }),
      );
      payments.getTransactionDetails.mockResolvedValueOnce({
        ...payment,
        status: 'success',
      });
      await send().expect(200);
    }
    expect(notify).toHaveBeenCalledTimes(3);
    expect(attempts.recordGatewayResult).toHaveBeenCalledTimes(3);
    verify.mockResolvedValueOnce({ ...success, minorAmount: 1 });
    await pay().expect(409);
    verify.mockResolvedValueOnce({ status: 'pending' });
    await pay().expect(503);
    attempts.findWebhookTarget.mockResolvedValueOnce(null);
    await pay().expect(200);
    expect(attempts.recordGatewayResult).toHaveBeenCalledTimes(3);
  } finally {
    await app.close();
  }
});

it('queues only signed references and propagates queue failures', async () => {
  const add = vi.fn();
  const receiver = new ReceiveWebhook(
    new WebhookSignature(config),
    {} as ProcessWebhook,
    { add } as unknown as Queue<PaymentEvent>,
  );
  const send = () =>
    receiver.execute(
      PaymentGateway.PAYSTACK,
      { 'paystack-signature': header() },
      Buffer.from(paystackBody),
    );
  await send();
  await send();
  expect(add.mock.calls[0]).toEqual(add.mock.calls[1]);
  expect(add.mock.calls[0][1]).toEqual({
    gateway: 'paystack',
    reference: 'attempt',
  });
  add.mockRejectedValueOnce(new Error('offline'));
  await expect(send()).rejects.toThrow('Webhook queue unavailable');
});

it('accepts legacy Paystack and optional Flutterwave HMAC only in the configured mode', () => {
  const signer = new WebhookSignature(
    new ConfigService({
      PAYSTACK_WEBHOOK_SECRET: '',
      PAYSTACK_SECRET_KEY: 'legacy',
      FLUTTERWAVE_WEBHOOK_SECRET: 'hash',
      FLUTTERWAVE_WEBHOOK_MODE: 'hmac',
    }),
  );
  const body = Buffer.from(paystackBody);
  signer.check(
    PaymentGateway.PAYSTACK,
    { 'x-paystack-signature': sign(paystackBody, 'legacy') },
    body,
  );
  signer.check(
    PaymentGateway.FLUTTERWAVE,
    {
      'flutterwave-signature': createHmac('sha256', 'hash')
        .update(body)
        .digest('base64'),
    },
    body,
  );
  expect(() =>
    signer.check(PaymentGateway.FLUTTERWAVE, { 'verif-hash': 'hash' }, body),
  ).toThrow('Invalid webhook signature');
  expect(() =>
    new WebhookSignature(config).check(
      PaymentGateway.PAYSTACK,
      { 'x-paystack-signature': sign(paystackBody, 'legacy') },
      body,
    ),
  ).toThrow('Invalid webhook signature');
});
