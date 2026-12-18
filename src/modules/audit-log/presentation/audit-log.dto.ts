import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '../../../common/presentation/dto/pagination.dto.js';
import { actions, type AuditAction } from '../domain/audit-log.js';
export class AuditFiltersDto extends PaginationDto {
  @ApiPropertyOptional({ enum: [...actions] })
  @IsOptional()
  @IsIn(actions)
  action?: AuditAction;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  actorId?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  resourceId?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'Inclusive start' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'Inclusive end' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}
