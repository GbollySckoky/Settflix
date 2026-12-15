export abstract class MailPort {
  abstract sendVerificationEmail(
    email: string,
    verificationCode: string,
  ): Promise<void>;
}
