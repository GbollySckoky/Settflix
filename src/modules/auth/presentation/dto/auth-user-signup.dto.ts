import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  Matches,
  IsEmail,
  IsNotEmpty,
  IsString,
} from 'class-validator';

export class AuthDto {
  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/)
  @ApiPropertyOptional({
    pattern: '^[a-f0-9]{64}$',
    writeOnly: true,
    description: 'Token from a merchant invitation, for invited signups only.',
  })
  invitationToken?: string;

  @IsString()
  @IsNotEmpty()
  @ApiProperty({ example: 'Sam', minLength: 1 })
  firstName: string;

  @IsString()
  @IsNotEmpty()
  @ApiProperty({ example: 'Lee', minLength: 1 })
  lastName: string;

  @IsString()
  @IsNotEmpty()
  @IsEmail()
  @ApiProperty({ format: 'email', example: 'sam@example.com' })
  email: string;

  @IsString()
  @IsNotEmpty()
  @ApiProperty({
    format: 'password',
    writeOnly: true,
    minLength: 1,
    description: 'Enter the password. The server handles hashing.',
  })
  passwordHash: string;
}
