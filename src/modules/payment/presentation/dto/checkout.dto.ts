import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { IsEnum, ValidateIf } from 'class-validator';
import {
  ApiPropertyOptional,
  ApiProperty,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { CustomerDto } from '../../../customer/presentation/dto/customer.dto.js';
import { IsDefined, IsObject, ValidateNested, IsJWT } from 'class-validator';
import { PaymentDto } from './payment.dto.js';
export class CreateCheckoutDto extends OmitType(PaymentDto, [
  'customerId',
  'paymentGateway',
  'paymentMethod',
] as const) {}
export class InitializeCheckoutDto extends PickType(PaymentDto, [
  'paymentMethod',
] as const) {
  @ApiPropertyOptional({
    enum: PaymentGateway,
    description:
      'Omit for automatic selection among eligible merchant gateways.',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsEnum(PaymentGateway)
  paymentGateway?: PaymentGateway;
  @ApiProperty({
    type: CustomerDto,
    description: 'Contact information supplied by the guest at checkout.',
  })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CustomerDto)
  customer: CustomerDto;

  @ApiProperty({
    description:
      'Paste data.checkoutToken from the checkout session response. Valid for 15 minutes.',
    example: '<checkoutToken>',
  })
  @IsJWT()
  checkoutToken: string;
}

export class CheckoutStatusDto extends PickType(InitializeCheckoutDto, [
  'checkoutToken',
] as const) {}
