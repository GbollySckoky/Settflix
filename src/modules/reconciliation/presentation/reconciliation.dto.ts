import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, IsIn } from 'class-validator';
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
