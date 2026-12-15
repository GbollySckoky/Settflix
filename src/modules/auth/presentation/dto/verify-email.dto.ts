import { IsEmail, Matches } from 'class-validator';

export class VerifyEmailDto {
  @IsEmail()
  email: string;

  @Matches(/^[0-9]{6}$/, { message: 'code must contain exactly six digits' })
  code: string;
}
