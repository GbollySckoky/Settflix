import { MAX_VERIFICATION_ATTEMPTS } from '../../domain/auth.constant.js';

import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import { AuthCrypto } from '../ports/auth-crypto.js';
import { TokenIssuer } from '../ports/token.js';

@Injectable()
export class VerifyEmailUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly crypto: AuthCrypto,
    private readonly tokens: TokenIssuer,
  ) {}

  async execute(email: string, code: string) {
    const user = await this.users.findForVerification(email);
    if (!user) {
      throw new ConflictException('User not found');
    }

    if (user.verificationAttempts >= MAX_VERIFICATION_ATTEMPTS) {
      throw new ConflictException('Maximum verification attempts exceeded');
    }

    if (
      !user.verificationCode ||
      !user.verificationCodeExpiresAt ||
      user.verificationCodeExpiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Verification code has expired. Please request a new code.',
      );
    }

    const codeMatches = await this.crypto.matchesVerificationCode(
      email,
      code,
      user.verificationCode,
    );
    if (!codeMatches) {
      const verificationAttempts = user.verificationAttempts + 1;
      await this.users.setVerificationAttempts(email, verificationAttempts);
      throw new ConflictException('Invalid verification code');
    }

    if (!(await this.users.verifyEmail(user.id, user.verificationCode)))
      throw new BadRequestException('Invalid or expired verification code');
    return {
      message: 'Account verified successfully',

      ...this.tokens.signToken(user.id, user.email),
    };
  }
}
