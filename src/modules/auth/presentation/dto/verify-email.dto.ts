import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, Matches } from 'class-validator';

export class VerifyEmailDto {
  @IsEmail()
  @ApiProperty({ format: 'email', example: 'sam@example.com' })
  email: string;

  @Matches(/^[0-9]{6}$/, { message: 'code must contain exactly six digits' })
  @ApiProperty({ pattern: '^[0-9]{6}$', example: '012345', writeOnly: true })
  code: string;
}
