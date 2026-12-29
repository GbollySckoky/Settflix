import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaymentCurrency } from '../../payment/domain/enum/payment-currency.js';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { PaymentMethod } from '../../payment/domain/enum/payment-method.js';
import { RoutingStrategy } from '../domain/routing-strategy.js';

export class CreateRoutingRuleDto {
  @ApiProperty({ example: 'NGN card primary' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name: string;
  @ApiProperty({ enum: RoutingStrategy })
  @IsEnum(RoutingStrategy)
  strategy: RoutingStrategy;
  @ApiProperty({ minimum: 1, maximum: 1000 })
  @IsInt()
  @Min(1)
  @Max(1000)
  priority: number;
  @ApiPropertyOptional({ enum: PaymentGateway })
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway;
  @ApiPropertyOptional({ enum: PaymentCurrency })
  @IsOptional()
  @IsEnum(PaymentCurrency)
  currency?: PaymentCurrency;
  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateRoutingRuleDto extends PartialType(CreateRoutingRuleDto) {}
