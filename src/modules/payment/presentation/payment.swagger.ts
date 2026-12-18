import { ApiResponse, type SchemaObject } from '@nestjs/swagger';
import { PaymentStatus } from '../domain/enum/payment-status.js';
import { PaymentGateway } from '../domain/enum/payment-gateway.js';
import { PaymentMethod } from '../domain/enum/payment-method.js';
import { PaymentCurrency } from '../domain/enum/payment-currency.js';

function record(
  properties: Record<string, SchemaObject>,
  optional: string[] = [],
): SchemaObject {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
  };
}
const uuid: SchemaObject = { type: 'string', format: 'uuid' };
const date: SchemaObject = { type: 'string', format: 'date-time' };
const paidAt = { ...date, nullable: true };
const reference: SchemaObject = { type: 'string', example: 'PAY-123456' };
const status: SchemaObject = {
  type: 'string',
  enum: Object.values(PaymentStatus),
  example: 'success',
};
const payment = {
  reference,
  status,
  amount: { type: 'string', example: '1500.50' },
  currency: {
    type: 'string',
    enum: Object.values(PaymentCurrency),
    example: 'NGN',
  },
  paymentGateway: {
    type: 'string',
    enum: Object.values(PaymentGateway),
    example: 'paystack',
  },
  paymentMethod: {
    type: 'string',
    enum: Object.values(PaymentMethod),
    example: 'card',
  },
} satisfies Record<string, SchemaObject>;

export const transactionSchema = record({
  ...payment,
  id: uuid,
  merchantId: uuid,
  customerId: uuid,
  metadata: { type: 'object', additionalProperties: true },
  paidAt,
  expiresAt: { ...date, nullable: true },
  createdAt: date,
  updatedAt: date,
});
export const sessionSchema = record({
  checkoutToken: {
    type: 'string',
    description:
      'Signed guest token. Copy the actual value into guest requests.',
    example: '<checkoutToken>',
  },
  expiresInSeconds: { type: 'integer', example: 900 },
});
export const initializationSchema = record(
  {
    ...payment,
    status: { ...status, example: 'pending' },
    checkoutUrl: {
      type: 'string',
      format: 'uri',
      example: 'https://checkout.example.com/pay/session',
      description:
        'Open this hosted checkout URL when present. Completed orders have no checkout URL.',
    },
  },
  ['checkoutUrl'],
);
export const verificationSchema = record({ reference, status });
export const statusSchema = record({ reference, status, paidAt });

export function ApiPaymentResult(
  code: 200 | 201,
  description: string,
  data: SchemaObject,
) {
  return ApiResponse({
    status: code,
    description,
    schema: record({ success: { type: 'boolean', example: true }, data }),
  });
}
export function ApiPaymentError(code: number, description: string) {
  return ApiResponse({
    status: code,
    description,
    schema: record({
      success: { type: 'boolean', example: false },
      statusCode: { type: 'integer', example: code },
      message: { type: 'string', example: description },
      path: { type: 'string' },
      timestamp: date,
    }),
  });
}
