import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class AuthUserLoginDto {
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
