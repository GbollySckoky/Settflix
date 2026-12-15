import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { LoginUseCase } from '../../application/use-cases/login.use-case.js';
import { SignupUseCase } from '../../application/use-cases/signup.use-case.js';
import { VerifyEmailUseCase } from '../../application/use-cases/verify-email.use-case.js';
import { AuthUserLoginDto } from '../dto/auth-user-login.dto.js';
import { AuthDto } from '../dto/auth-user-signup.dto.js';
import { VerifyEmailDto } from '../dto/verify-email.dto.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly signupUseCase: SignupUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly verifyEmailUseCase: VerifyEmailUseCase,
  ) {}

  @Post('signup')
  async signup(@Body() dto: AuthDto) {
    const { message } = await this.signupUseCase.execute(dto);
    return { message };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: AuthUserLoginDto) {
    return this.loginUseCase.execute(dto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.verifyEmailUseCase.execute(dto.email, dto.code);
  }
}
