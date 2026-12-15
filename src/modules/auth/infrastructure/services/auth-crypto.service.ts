import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomInt, createHmac, timingSafeEqual } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { AuthCrypto } from '../../application/ports/auth-crypto.js';

@Injectable()
export class AuthCryptoService extends AuthCrypto {
  constructor(private readonly config: ConfigService) {
    super();
  }
  hashPassword(password: string) {
    return bcrypt.hash(password, 10);
  }
  matchesPassword(password: string, hash: string) {
    return bcrypt.compare(password, hash);
  }
  generateVerificationCode() {
    return randomInt(100000, 1000000).toString();
  }
  hashVerificationCode(email: string, verificationCode: string) {
    const key = this.config.getOrThrow('JWT_SECRET_KEY');
    const hashedVerificationCode = createHmac('sha256', key)
      .update(`${email}${verificationCode}`)
      .digest('hex');
    return `${hashedVerificationCode}`;
  }
  async matchesVerificationCode(
    email: string,
    code: string,
    stored: string,
  ): Promise<boolean> {
    // Codes issued before deployment remain valid until their existing expiry.
    if (/^\$2[aby]\$/.test(stored)) return bcrypt.compare(code, stored);
    const digest = stored.replace(/^hmac-sha256:/, '');
    if (!/^[a-f0-9]{64}$/.test(digest)) return false;
    return timingSafeEqual(
      Buffer.from(this.hashVerificationCode(email, code), 'hex'),
      Buffer.from(digest, 'hex'),
    );
  }
}
