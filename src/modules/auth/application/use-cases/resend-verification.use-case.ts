import { MailPort } from '../ports/mail.port.js';
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { VERIFICATION_CODE_EXPIRATION_MINUTES } from '../../domain/auth.constant.js';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import { AuthCrypto } from '../ports/auth-crypto.js';

@Injectable()
export class ResendVerificationUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly crypto: AuthCrypto,
    private readonly mail: MailPort,
  ) {}
  async execute(input: { email: string; passwordHash: string }) {
    const email = input.email.toLowerCase();
    const user = await this.users.findForLogin(email);
    if (
      !user ||
      !(await this.crypto.matchesPassword(
        input.passwordHash,
        user.passwordHash,
      ))
    )
      throw new UnauthorizedException('Invalid credentials');
    const code = this.crypto.generateVerificationCode();
    const saved = await this.users.replaceVerificationCode(
      user.id,
      this.crypto.hashVerificationCode(email, code),
      new Date(Date.now() + VERIFICATION_CODE_EXPIRATION_MINUTES),
    );
    if (!saved)
      throw new ConflictException(
        'Account already verified or code recently issued',
      );
    await this.mail.sendVerificationEmail(email, code);
    return { message: 'Verification code sent' };
  }
}
