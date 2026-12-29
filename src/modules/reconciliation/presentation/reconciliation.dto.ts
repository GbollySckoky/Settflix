import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsUUID,
  IsIn,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import type { Outcome } from '../domain/reconciliation.js';
const outcomes: Outcome[] = [
  'matched',
  'mismatch',
  'pending',
  'unavailable',
  'missing_attempt',
];
export class ReconciliationFilters extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paymentId?: string;
  @ApiPropertyOptional({ enum: outcomes })
  @IsOptional()
  @IsIn(outcomes)
  outcome?: Outcome;
}

export class CreateReconciliationRunDto {
  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: 50,
    uniqueItems: true,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  paymentIds: string[];
}
