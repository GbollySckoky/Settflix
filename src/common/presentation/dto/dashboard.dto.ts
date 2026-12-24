import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from './pagination.dto.js';
export class PeriodDto {
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}
export class PlatformPeriodDto extends PeriodDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  merchantId?: string;
}
const states = [
  'initiated',
  'pending',
  'ongoing',
  'processing',
  'queued',
  'success',
  'failed',
  'declined',
  'abandoned',
  'reversed',
  'unknown',
];
const gateways = ['paystack', 'flutterwave', 'monnify'];
export class AttemptsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: states })
  @IsOptional()
  @IsIn(states)
  status?: string;
  @ApiPropertyOptional({ enum: gateways })
  @IsOptional()
  @IsIn(gateways)
  gateway?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}
export class PlatformAttemptsDto extends AttemptsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  merchantId?: string;
}
