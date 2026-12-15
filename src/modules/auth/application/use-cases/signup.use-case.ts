import { MailPort } from '../ports/mail.port.js';
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { VERIFICATION_CODE_EXPIRATION_MINUTES } from '../../domain/auth.constant.js';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import { AuthCrypto } from '../ports/auth-crypto.js';
import type { NewUser } from '../../domain/entities/user.entity.js';

@Injectable()
export class SignupUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly crypto: AuthCrypto,
    private readonly mail: MailPort,
  ) {}
  async execute(
    input: Pick<
      NewUser,
      'firstName' | 'lastName' | 'email' | 'passwordHash'
    > & { invitationToken?: string },
  ) {
    const email = input.email.toLowerCase();
    const verificationCode = this.crypto.generateVerificationCode();
    const user = await this.users.create(
      {
        firstName: input.firstName,
        lastName: input.lastName,
        email,
        passwordHash: await this.crypto.hashPassword(input.passwordHash),
        verificationCode: this.crypto.hashVerificationCode(
          email,
          verificationCode,
        ),
        verificationCodeExpiresAt: new Date(
          Date.now() + VERIFICATION_CODE_EXPIRATION_MINUTES,
        ),
        verificationAttempts: 0,
      },
      input.invitationToken
        ? createHash('sha256').update(input.invitationToken).digest('hex')
        : undefined,
    );
    await this.mail.sendVerificationEmail(email, verificationCode);
    return {
      message: `${user.firstName} ${user.lastName} registered successfully. Please check your email for the verification code.`,
    };
  }
}
