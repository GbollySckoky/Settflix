import type { PaymentMetadata } from '../../domain/interface/payment.interface.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsObject, IsString, IsUUID, Matches } from 'class-validator';
import { PaymentCurrency } from '../../domain/enum/payment-currency.js';
import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { PaymentMethod } from '../../domain/enum/payment-method.js';

const amountPattern = /^(?!0+(?:\.0+)?$)\d{1,8}(?:\.\d{1,2})?$/;

export class PaymentDto {
  @IsUUID()
  @ApiProperty({
    format: 'uuid',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  customerId: string;

  // NumericString(10, 2) allows eight whole digits and two fractional digits.
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(amountPattern, {
    message:
      'amount must be between 0.01 and 99999999.99 with at most two decimal places',
  })
  @ApiProperty({
    description: 'Positive amount with up to two decimal places.',
    example: '1500.50',
    oneOf: [
      { type: 'string', pattern: amountPattern.source },
      { type: 'number', minimum: 0.01, maximum: 99999999.99, multipleOf: 0.01 },
    ],
  })
  amount: string;

  @IsEnum(PaymentCurrency)
  @ApiProperty({ enum: PaymentCurrency, example: 'NGN' })
  currency: PaymentCurrency;

  @IsString()
  @Matches(/\S/)
  @ApiProperty({ example: 'PAY-123456', pattern: '\\S' })
  reference: string;

  @IsString()
  @Matches(/\S/)
  @ApiProperty({
    description: 'Reuse this key for retries of the same payment.',
    example: 'checkout-42',
    pattern: '\\S',
  })
  idempotencyKey: string;

  @IsEnum(PaymentGateway)
  @ApiProperty({ enum: PaymentGateway, example: 'paystack' })
  paymentGateway: PaymentGateway;

  @IsEnum(PaymentMethod)
  @ApiProperty({ enum: PaymentMethod, example: 'card' })
  paymentMethod: PaymentMethod;

  @IsObject()
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    default: {},
    example: { orderId: '42' },
  })
  metadata: PaymentMetadata = {};
}
