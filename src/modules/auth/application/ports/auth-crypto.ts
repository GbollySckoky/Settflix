export abstract class AuthCrypto {
  abstract hashPassword(password: string): Promise<string>;
  abstract matchesPassword(password: string, hash: string): Promise<boolean>;
  abstract generateVerificationCode(): string;
  abstract hashVerificationCode(email: string, code: string): string;
  abstract matchesVerificationCode(
    email: string,
    code: string,
    stored: string,
  ): Promise<boolean>;
}
