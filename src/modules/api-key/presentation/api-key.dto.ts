import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ApiKeyEnvironment } from '../../payment/domain/enum/api-key-environment.js';

export class CreateApiKeyDto {
  @ApiProperty({ example: 'Production backend' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name: string;

  @ApiProperty({ enum: ApiKeyEnvironment })
  @IsEnum(ApiKeyEnvironment)
  environment: ApiKeyEnvironment;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
