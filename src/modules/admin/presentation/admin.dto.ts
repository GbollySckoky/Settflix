// Validates filters and pagination
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsUUID,
  IsString,
  MaxLength,
  IsDateString,
  IsIn,
} from 'class-validator';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import {
  merchantStatuses,
  statuses,
  outcomes,
} from '../domain/admin.repository.js';
export class DirectoryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Partial name or email', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
export class MerchantFiltersDto extends DirectoryDto {
  @ApiPropertyOptional({ enum: [...merchantStatuses] })
  @IsOptional()
  @IsIn(merchantStatuses)
  status?: (typeof merchantStatuses)[number];
}
export class RecordsDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  merchantId?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}
export class ReconciliationsDto extends RecordsDto {
  @ApiPropertyOptional({
    enum: [...outcomes],
    description: 'Outcome of the recorded check',
  })
  @IsOptional()
  @IsIn(outcomes)
  outcome?: (typeof outcomes)[number];
}
export class TransactionsDto extends RecordsDto {
  @ApiPropertyOptional({ enum: [...statuses] })
  @IsOptional()
  @IsIn(statuses)
  status?: (typeof statuses)[number];
  @ApiPropertyOptional({ description: 'Exact payment reference' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;
}
