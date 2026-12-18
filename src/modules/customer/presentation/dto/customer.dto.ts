import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PaginationDto } from '../../../../common/presentation/dto/pagination.dto.js';

export class CustomerDto {
  @ApiProperty({ format: 'email', example: 'sam@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Sam', minLength: 1 })
  @IsString()
  @Matches(/\S/)
  firstName: string;

  @ApiProperty({ example: 'Lee', minLength: 1 })
  @IsString()
  @Matches(/\S/)
  lastName: string;

  @ApiProperty({ example: '+2348012345678', minLength: 1 })
  @IsString()
  @Matches(/\S/)
  phone: string;
}

export class CustomerEmailDto extends PickType(CustomerDto, ['email']) {}

export class CustomerFiltersDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'email' })
  @IsOptional()
  @IsEmail()
  email?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  phone?: string;
  @ApiPropertyOptional({ description: 'Search names, email or phone' })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  search?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  createdFrom?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  createdTo?: string;
}
