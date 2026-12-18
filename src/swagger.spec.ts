import { PaymentController } from './modules/payment/presentation/controller/payment.controller.js';
import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { AuthController } from './modules/auth/presentation/controllers/auth.controller.js';
import { CustomerController } from './modules/customer/presentation/controllers/customer.controller.js';
import { MerchantController } from './modules/merchant/presentation/controller/merchant.controller.js';
import { createApiDocument } from './swagger.js';

it('publishes DTO schemas and merchant pagination in Swagger', async () => {
  const module = await Test.createTestingModule({
    controllers: [
      PaymentController,
      AuthController,
      MerchantController,
      CustomerController,
    ],
  })
    .useMocker(() => ({}))
    .compile();
  const app = module.createNestApplication();
  try {
    const doc = createApiDocument(app);
    const schemas = doc.components?.schemas;
    expect(doc.info.title).toBe('Settlix API');
    const base = '/merchants/{merchantId}/payments';
    for (const [route, body, code, field] of [
      ['checkout-sessions', 'CreateCheckoutDto', 201, 'checkoutToken'],
      ['initialize', 'InitializeCheckoutDto', 201, 'checkoutUrl'],
      ['verify', 'CheckoutStatusDto', 200, 'status'],
      ['status', 'CheckoutStatusDto', 200, 'paidAt'],
    ] as const) {
      const op = doc.paths[base + '/' + route]?.post;
      expect(op?.requestBody).toMatchObject({
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/' + body },
          },
        },
      });
      expect(op?.responses[code]).toMatchObject({
        content: {
          'application/json': {
            schema: {
              properties: {
                success: { example: true },
                data: { properties: { [field]: expect.any(Object) } },
              },
            },
          },
        },
      });
      expect(op?.responses[400]).toBeDefined();
      expect(op?.responses[401]).toBeDefined();
      expect(op?.security ?? []).toEqual(
        route === 'checkout-sessions' ? [{ bearer: [] }] : [],
      );
    }
    expect(doc.paths[base + '/verify']?.post?.responses[502]).toBeDefined();
    expect(doc.paths[base + '/status']?.post?.responses[502]).toBeUndefined();
    for (const route of [base, base + '/{id}']) {
      expect(doc.paths[route]?.get?.security).toEqual([{ bearer: [] }]);
      expect(doc.paths[route]?.get?.responses[403]).toBeDefined();
    }
    expect(
      Object.keys(
        (schemas?.InitializeCheckoutDto as { properties: object }).properties,
      ).sort(),
    ).toEqual(['checkoutToken', 'customer', 'paymentGateway', 'paymentMethod']);

    for (const name of [
      'AuthDto',
      'AuthUserLoginDto',
      'VerifyEmailDto',
      'MerchantDto',
      'InviteMemberDto',
      'AcceptInvitationDto',
      'PaymentDto',
      'CustomerDto',

      'CustomerEmailDto',
      'CustomerFiltersDto',
    ]) {
      expect(schemas?.[name], name).toMatchObject({
        type: 'object',
        properties: expect.any(Object),
      });
    }
    expect(schemas?.PaymentDto).toMatchObject({
      properties: {
        amount: { oneOf: expect.any(Array) },
        paymentGateway: { enum: expect.arrayContaining(['paystack']) },
      },
    });
    const customers = '/merchants/{merchantId}/customers';
    expect(doc.paths[customers]?.post).toBeUndefined();
    expect(schemas?.CreateCheckoutDto).not.toHaveProperty(
      'properties.customerId',
    );
    expect(schemas?.CreateCheckoutDto).not.toHaveProperty(
      'properties.customer',
    );
    expect(doc.paths[customers + '/{customerId}']?.patch).toBeUndefined();
    expect(doc.paths[customers + '/{customerId}']?.delete).toBeUndefined();
    expect(doc.paths[customers + '/by-email']?.get).toBeDefined();
    expect(doc.paths[customers + '/{customerId}']).toMatchObject({
      get: expect.any(Object),
    });
    for (const route of [
      '/merchants',
      '/merchants/{merchantId}/members',
      customers,
    ]) {
      const operation = doc.paths[route]?.get;
      expect(operation?.security).toEqual([{ bearer: [] }]);
      expect(operation?.parameters).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'page',
            in: 'query',
            required: false,
            schema: expect.objectContaining({ default: 1 }),
          }),
          expect.objectContaining({
            name: 'limit',
            in: 'query',
            required: false,
            schema: expect.objectContaining({ default: 20, maximum: 100 }),
          }),
        ]),
      );
    }
  } finally {
    await app.close();
  }
});
