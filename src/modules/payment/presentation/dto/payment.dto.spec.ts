import { BadRequestException } from '@nestjs/common';
import { expect, it } from 'vitest';
import { CustomValidationPipe } from '../../../../common/presentation/pipe/validation.pipe.js';
import { PaymentDto } from './payment.dto.js';

const pipe = new CustomValidationPipe();
const body = {
  customerId: '550e8400-e29b-41d4-a716-446655440000',
  amount: '1500.50',
  currency: 'NGN',
  reference: 'order-42',
  idempotencyKey: 'checkout-42',
  paymentGateway: 'monnify',
  paymentMethod: 'bankTransfer',
};

function parse(changes: Record<string, unknown>) {
  return pipe.transform(
    { ...body, ...changes },
    { type: 'body', metatype: PaymentDto },
  );
}

it.each(['0.01', '99999999.99', '1500.50', 1500.5])(
  'accepts %s as a decimal string',
  async (amount) => {
    expect(await parse({ amount })).toEqual({
      ...body,
      amount: String(amount),
      metadata: {},
    });
  },
);

it.each([
  { amount: 0 },
  { amount: '0.00' },
  { amount: -1 },
  { amount: '12.345' },
  { amount: '100000000' },
  { amount: '1e3' },
  { customerId: 'bad' },
  { currency: 'ABC' },
  { paymentMethod: 'cash' },
  { paymentGateway: 'monify' },
  { reference: ' ' },
  { idempotencyKey: undefined },
  { metadata: [] },
  { merchantId: 'other' },
  { status: 'success' },
])('rejects invalid or server-controlled fields %o', async (changes) => {
  await expect(parse(changes)).rejects.toThrow(BadRequestException);
});
