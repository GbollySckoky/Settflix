import { ConfigService } from '@nestjs/config';
import { it, expect, vi, afterEach } from 'vitest';
import { GatewayResolver } from './application/gateway-resolver.service.js';
import { PaystackAdapter } from './infrastructure/paystack.adapter.js';
import { FlutterwaveAdapter } from './infrastructure/flutterwave.adapter.js';
import { MonnifyAdapter } from './infrastructure/monnify.adapter.js';
import { PaymentGateway } from '../payment/domain/enum/payment-gateway.js';
import { PaymentCurrency } from '../payment/domain/enum/payment-currency.js';
import { PaymentMethod } from '../payment/domain/enum/payment-method.js';

const config = new ConfigService({
  PAYMENT_REDIRECT_URL: 'https://store.example/return',
  PAYSTACK_SECRET_KEY: 'test',
  FLUTTERWAVE_SECRET_KEY: 'test',
  MONNIFY_ENV: 'sandbox',
  MONNIFY_API_KEY: 'key',
  MONNIFY_SECRET_KEY: 'secret',
  MONNIFY_CONTRACT_CODE: 'code',
});
const resolver = new GatewayResolver(
  new PaystackAdapter(config),
  new FlutterwaveAdapter(config),
  new MonnifyAdapter(config),
);
const order = {
  reference: 'unique',
  email: 'buyer@example.com',
  amount: '10.50',
  name: 'Test Buyer',
  currency: PaymentCurrency.NGN,
  paymentMethod: PaymentMethod.CARD,
};
const checkoutUrl = 'https://checkout.example/pay';
const token = {
  requestSuccessful: true,
  responseBody: { accessToken: 'token' },
};
afterEach(() => vi.unstubAllGlobals());
it.each([
  {
    gateway: PaymentGateway.PAYSTACK,
    init: {
      status: true,
      data: { authorization_url: checkoutUrl, reference: 'unique' },
    },
    verify: {
      status: true,
      data: {
        amount: 1050,
        reference: 'unique',
        currency: 'NGN',
        status: 'success',
      },
    },
    body: { reference: 'unique', amount: 1050 },
    path: 'transaction/verify/unique',
  },
  {
    gateway: PaymentGateway.FLUTTERWAVE,
    init: { status: 'success', data: { link: checkoutUrl } },
    verify: {
      status: 'success',
      data: {
        amount: 10.5,
        tx_ref: 'unique',
        flw_ref: 'flw-id',
        currency: 'NGN',
        status: 'successful',
      },
    },
    body: { tx_ref: 'unique', amount: '10.50' },
    path: 'verify_by_reference?tx_ref=unique',
  },
  {
    gateway: PaymentGateway.MONNIFY,
    init: {
      requestSuccessful: true,
      responseBody: {
        checkoutUrl,
        paymentReference: 'unique',
        transactionReference: 'M|1',
      },
    },
    verify: {
      requestSuccessful: true,
      responseBody: {
        amountPaid: '10.50',
        paymentReference: 'unique',
        transactionReference: 'M|1',
        currencyCode: 'NGN',
        paymentStatus: 'PAID',
      },
    },
    body: { paymentReference: 'unique', amount: 10.5 },
    path: 'v2/transactions/M%7C1',
  },
])(
  'initializes and verifies $gateway using provider-specific references and amounts',
  async ({ gateway, init, verify, body, path }) => {
    const adapter = resolver.resolve(gateway);
    const responses =
      gateway === 'monnify' ? [token, init, token, verify] : [init, verify];
    const fetch = vi.fn(async (_url: string, _options: RequestInit) =>
      Response.json(responses.shift()),
    );
    vi.stubGlobal('fetch', fetch);
    adapter.validate(order.paymentMethod, order.currency);
    const checkout = await adapter.initialize(order);
    expect(checkout.checkoutUrl).toBe(checkoutUrl);
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toMatchObject(
      body,
    );
    expect(
      await adapter.verify({ ...checkout, reference: order.reference }),
    ).toMatchObject({
      status: 'success',
      minorAmount: 1050,
      currency: 'NGN',
      reference: 'unique',
    });
    expect(fetch.mock.calls.at(-1)?.[0]).toContain(path);
  },
);
it('rejects a mismatched reference and does not expose remote failures', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          status: true,
          data: { reference: 'other', status: 'success' },
        }),
      )
      .mockRejectedValueOnce(new Error('secret')),
  );
  const adapter = resolver.resolve(PaymentGateway.PAYSTACK);
  await expect(
    adapter.verify({ reference: 'unique', providerReference: null }),
  ).rejects.toThrow('Unexpected gateway response');
  await expect(adapter.initialize(order)).rejects.toThrow(
    'Could not confirm gateway response',
  );
});

const refund = {
  id: 'r1',
  attemptReference: 'unique',
  transactionReference: 'remote',
  currency: 'NGN',
  amount: '150.50',
  reason: 'Cancelled',
};
function mockResponses(...responses: unknown[]) {
  const fetch = vi.fn(async (_url: string, _opts: RequestInit) =>
    Response.json(responses.shift()),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
it('uses minor units for Paystack refunds and polls by refund ID', async () => {
  const data = { id: 21, amount: 15050, currency: 'NGN', status: 'pending' };
  const fetch = mockResponses(
    { status: true, data },
    { status: true, data: { ...data, status: 'processed' } },
  );
  const adapter = resolver.resolve(PaymentGateway.PAYSTACK);
  expect(await adapter.refund(refund)).toEqual({
    status: 'pending',
    providerRefundId: '21',
  });
  expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toMatchObject({
    transaction: 'unique',
    amount: 15050,
  });
  expect((await adapter.refundStatus(refund, '21')).status).toBe('processed');
  expect(fetch.mock.calls[1][0]).toBe('https://api.paystack.co/refund/21');
});
it('uses verified Flutterwave transaction ID and keeps completed pending until disbursed', async () => {
  const data = {
    id: 88,
    amount_refunded: 150.5,
    status: 'completed',
    flw_ref: 'remote',
  };
  const fetch = mockResponses(
    {
      status: 'success',
      data: {
        tx_ref: 'unique',
        id: 18,
        amount: 500,
        currency: 'NGN',
        status: 'successful',
        flw_ref: 'remote',
      },
    },
    { status: 'success', data },
    { ...data, status: 'completed-mpgs' },
  );
  const adapter = resolver.resolve(PaymentGateway.FLUTTERWAVE);
  expect((await adapter.refund(refund)).status).toBe('pending');
  expect(fetch.mock.calls[1][0]).toContain('/transactions/18/refund');
  expect((await adapter.refundStatus(refund, '88')).status).toBe('processed');
});
it('uses the original Monnify transaction reference and local refund ID', async () => {
  const data = {
    transactionReference: 'remote',
    refundReference: 'r1',
    refundAmount: 150.5,
    refundStatus: 'COMPLETED',
  };
  const fetch = mockResponses(token, {
    requestSuccessful: true,
    responseBody: data,
  });
  const adapter = resolver.resolve(PaymentGateway.MONNIFY);
  expect(() => adapter.validateRefund('99.99', '200', 'NGN')).toThrow();
  expect((await adapter.refund(refund)).status).toBe('processed');
  expect(JSON.parse(String(fetch.mock.calls[1][1].body))).toMatchObject({
    transactionReference: 'remote',
    refundReference: 'r1',
    refundAmount: 150.5,
  });
});
