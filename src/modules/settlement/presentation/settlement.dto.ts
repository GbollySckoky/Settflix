import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsUUID,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
const amount = /^\d{1,14}(?:\.\d{1,2})?$/;
export class CreateSettlementDto {
  @ApiProperty({ example: 'SET-2026-001' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(128)
  reference: string;
  @ApiProperty({ type: [String], minItems: 1, maxItems: 50, uniqueItems: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  paymentIds: string[];
  @ApiProperty({
    example: '15.00',
    description: 'Total fees for this batch in the payment currency',
  })
  @IsString()
  @Matches(amount)
  feeAmount: string;
}
export class ReportReceiptDto {
  @ApiProperty({
    example: '985.00',
    description: 'Actual amount received according to the merchant',
  })
  @IsString()
  @Matches(amount)
  receivedAmount: string;
}
