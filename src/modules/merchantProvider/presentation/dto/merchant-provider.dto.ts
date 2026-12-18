import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsBoolean } from 'class-validator';
import { PaymentGateway } from '../../../payment/domain/enum/payment-gateway.js';
export class RegisterProviderDto {
  @ApiProperty({ enum: PaymentGateway })
  @IsEnum(PaymentGateway)
  provider: PaymentGateway;
}
export class ProviderStatusDto {
  @ApiProperty({ description: 'Activation requires a verified provider.' })
  @IsBoolean()
  isActive: boolean;
}
