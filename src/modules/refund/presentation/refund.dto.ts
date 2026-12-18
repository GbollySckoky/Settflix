import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsUUID,
  IsString,
  IsOptional,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
export class RequestRefundDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() paymentId: string;
  @ApiProperty({
    example: '1500.50',
    description:
      'Positive decimal in the original currency. Use the full payment amount for a full refund.',
  })
  @IsString()
  @Matches(/^(?!0+(?:\.0+)?$)\d{1,8}(?:\.\d{1,2})?$/)
  amount: string;
  @ApiProperty({ example: 'Order cancelled' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(64)
  reason: string;
  @ApiProperty({ example: 'refund-order-42-1' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  idempotencyKey: string;
}
export class RefundFiltersDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paymentId?: string;
}
