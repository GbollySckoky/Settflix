import {
  Controller,
  Post,
  Body,
  HttpCode,
  Header,
  applyDecorators,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  MaxLength,
  Matches,
  IsString,
  MinLength,
} from 'class-validator';
import { PasswordRecovery } from '../../application/password-recovery.js';
class ForgotDto {
  @ApiProperty({ format: 'email' }) @IsEmail() @MaxLength(254) email: string;
}
class ResetDto {
  @ApiProperty({ writeOnly: true }) @Matches(/^[a-f0-9]{64}$/) token: string;
  @ApiProperty({
    format: 'password',
    writeOnly: true,
    minLength: 12,
    description: 'At most 72 UTF-8 bytes',
  })
  @IsString()
  @MinLength(12)
  @MaxLength(72)
  password: string;
}
function endpoint(path: string, summary: string) {
  return applyDecorators(
    Post(path),
    HttpCode(200),
    Header('Cache-Control', 'no-store'),
    ApiTags(path.startsWith('admin/') ? 'Settlix Admin Auth' : 'Auth'),
    ApiOperation({ summary }),
  );
}
@Controller()
export class PasswordRecoveryController {
  constructor(private readonly recovery: PasswordRecovery) {}
  @endpoint('auth/forgot-password', 'Request a merchant password reset')
  forgot(@Body() dto: ForgotDto) {
    return this.recovery.request('merchant', dto.email);
  }
  @endpoint('auth/reset-password', 'Reset merchant credentials')
  reset(@Body() dto: ResetDto) {
    return this.recovery.reset('merchant', dto.token, dto.password);
  }
  @endpoint('admin/auth/forgot-password', 'Request a staff password reset')
  staffForgot(@Body() dto: ForgotDto) {
    return this.recovery.request('staff', dto.email);
  }
  @endpoint('admin/auth/reset-password', 'Reset staff credentials')
  staffReset(@Body() dto: ResetDto) {
    return this.recovery.reset('staff', dto.token, dto.password);
  }
}
