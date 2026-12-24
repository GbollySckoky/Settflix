import { SessionAccess } from './application/session-access.js';
import { PasswordRecovery } from './application/password-recovery.js';
import { PasswordRecoveryController } from './presentation/controllers/password-recovery.controller.js';
import { MailPort } from './application/ports/mail.port.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { ResendVerificationUseCase } from './application/use-cases/resend-verification.use-case.js';
import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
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
  controllers: [AuthController, PasswordRecoveryController],
  imports: [
    configuredMailModule,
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
    SessionAccess,
    PasswordRecovery,
    {
      provide: MailPort,
      inject: [MailService],
      useFactory: (service: MailService): MailPort => ({
        async sendVerificationEmail(email, code) {
          await service.sendVerificationEmail(email, code);
        },
      }),
    },
    ResendVerificationUseCase,
    SignupUseCase,
    LoginUseCase,
    VerifyEmailUseCase,
    JwtStrategy,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: AuthCrypto, useClass: AuthCryptoService },
    { provide: TokenIssuer, useClass: JwtTokenService },
  ],
  exports: [
    AuthCrypto,
    UserRepository,
    SignupUseCase,
    LoginUseCase,
    VerifyEmailUseCase,
  ],
})
export class AuthModule {}
