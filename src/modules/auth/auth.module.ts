import { ResendVerificationUseCase } from './application/use-cases/resend-verification.use-case.js';
import { AccountMailer } from '../../infrastructure/mail/account-mailer.js';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AuthCrypto } from './application/ports/auth-crypto.js';
import { TokenIssuer } from './application/ports/token.js';
import { LoginUseCase } from './application/use-cases/login.use-case.js';
import { SignupUseCase } from './application/use-cases/signup.use-case.js';
import { VerifyEmailUseCase } from './application/use-cases/verify-email.use-case.js';
import { UserRepository } from './domain/repositories/user.repository.js';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user.repository.js';
import { AuthCryptoService } from './infrastructure/services/auth-crypto.service.js';
import { JwtTokenService } from './infrastructure/services/jwt-token.service.js';
import { JwtStrategy } from './infrastructure/strategies/jwt.strategy.js';

import { AuthController } from './presentation/controllers/auth.controller.js';

@Module({
  controllers: [AuthController],
  imports: [
    PrismaModule,
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET_KEY'),
      }),
    }),
  ],
  providers: [
    AccountMailer,
    ResendVerificationUseCase,
    SignupUseCase,
    LoginUseCase,
    VerifyEmailUseCase,
    JwtStrategy,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: AuthCrypto, useClass: AuthCryptoService },
    { provide: TokenIssuer, useClass: JwtTokenService },
  ],
  exports: [UserRepository, SignupUseCase, LoginUseCase, VerifyEmailUseCase],
})
export class AuthModule {}
