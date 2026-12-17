import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { AuthController } from './modules/auth/presentation/controllers/auth.controller.js';
import { CustomerController } from './modules/customer/presentation/controllers/customer.controller.js';
import { MerchantController } from './modules/merchant/presentation/controller/merchant.controller.js';
import { createApiDocument } from './swagger.js';

it('publishes DTO schemas and merchant pagination in Swagger', async () => {
  const module = await Test.createTestingModule({
    controllers: [AuthController, MerchantController, CustomerController],
  })
    .useMocker(() => ({}))
    .compile();
  const app = module.createNestApplication();
  try {
    const doc = createApiDocument(app);
    const schemas = doc.components?.schemas;
    for (const name of [
      'AuthDto',
      'AuthUserLoginDto',
      'VerifyEmailDto',
      'MerchantDto',
      'InviteMemberDto',
      'AcceptInvitationDto',
      'PaymentDto',
      'CustomerDto',
      'UpdateCustomerDto',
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
    expect(doc.paths[customers]?.post?.tags).toContain('Customers');
    expect(doc.paths[customers + '/by-email']?.get).toBeDefined();
    expect(doc.paths[customers + '/{customerId}']).toMatchObject({
      get: expect.any(Object),
      patch: expect.any(Object),
      delete: expect.any(Object),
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
