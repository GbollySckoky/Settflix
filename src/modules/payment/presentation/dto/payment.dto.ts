import { Transform } from 'class-transformer';
import { IsEnum, IsObject, IsString, IsUUID, Matches } from 'class-validator';
import { PaymentCurrency } from '../../domain/enum/payment-currency.js';
import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { PaymentMethod } from '../../domain/enum/payment-method.js';

export class PaymentDto {
  @IsUUID()
  customerId: string;

  // NumericString(10, 2) allows eight whole digits and two fractional digits.
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(/^(?!0+(?:\.0+)?$)\d{1,8}(?:\.\d{1,2})?$/, {
    message:
      'amount must be between 0.01 and 99999999.99 with at most two decimal places',
  })
  amount: string;

  @IsEnum(PaymentCurrency)
  currency: PaymentCurrency;

  @IsString()
  @Matches(/\S/)
  reference: string;

  @IsString()
  @Matches(/\S/)
  idempotencyKey: string;

  @IsEnum(PaymentGateway)
  paymentGateway: PaymentGateway;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsObject()
  metadata: Record<string, unknown> = {};
}
