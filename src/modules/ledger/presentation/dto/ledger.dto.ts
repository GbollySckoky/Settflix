import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsUUID,
  IsEnum,
  IsString,
  Matches,
  ValidateIf,
  IsArray,
  ArrayMinSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentCurrency } from '../../../payment/domain/enum/payment-currency.js';
import {
  LedgerAccountType,
  LedgerDirection,
  JournalEntryType,
} from '../../domain/enum/ledger.js';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';
export class CreateAccountDto {
  @ApiProperty({ example: 'Gateway clearing' })
  @IsString()
  @Matches(/\S/)
  name: string;
  @ApiProperty({ example: '1010' }) @IsString() @Matches(/\S/) code: string;
  @ApiProperty({ enum: LedgerAccountType })
  @IsEnum(LedgerAccountType)
  type: LedgerAccountType;
  @ApiPropertyOptional({ enum: PaymentCurrency, default: PaymentCurrency.NGN })
  @IsEnum(PaymentCurrency)
  currency: PaymentCurrency = PaymentCurrency.NGN;
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  merchantProviderId?: string;
}
export class EntryFiltersDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  ledgerAccountId?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  journalEntryId?: string;
}

export class JournalLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() ledgerAccountId: string;
  @ApiProperty({ example: '25.00' })
  @IsString()
  @Matches(/^\d{1,14}(?:\.\d{1,2})?$/)
  amount: string;
  @ApiProperty({ enum: LedgerDirection })
  @IsEnum(LedgerDirection)
  direction: LedgerDirection;
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  description?: string;
}
export class PostJournalDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  paymentId?: string;
  @ApiProperty() @IsString() @Matches(/\S/) reference: string;
  @ApiProperty() @IsString() @Matches(/\S/) idempotencyKey: string;
  @ApiProperty() @IsString() @Matches(/\S/) description: string;
  @ApiProperty({ enum: JournalEntryType })
  @IsEnum(JournalEntryType)
  type: JournalEntryType;
  @ApiProperty({ enum: PaymentCurrency })
  @IsEnum(PaymentCurrency)
  currency: PaymentCurrency;
  @ApiProperty({ type: [JournalLineDto], minItems: 2 })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  entries: JournalLineDto[];
}
