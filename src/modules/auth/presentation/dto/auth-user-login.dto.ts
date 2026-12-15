import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class AuthUserLoginDto {
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  passwordHash: string;
}
