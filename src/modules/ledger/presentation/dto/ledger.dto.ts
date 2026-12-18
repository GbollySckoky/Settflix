import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, IsEnum, IsString, Matches, ValidateIf } from 'class-validator';
import { PaymentCurrency } from '../../../payment/domain/enum/payment-currency.js';
import { LedgerAccountType } from '../../domain/enum/ledger.js';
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
