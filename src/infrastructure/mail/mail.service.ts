// adds jobs to the queue.
import {
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { Resend } from 'resend';
import {
  MAIL_QUEUE,
  SEND_VERIFICATION_EMAIL_JOB,
  type VerificationEmailJobData,
} from './mail.queue.js';

@Injectable()
export class MailService {
  private readonly resend: Resend;
  private readonly authFromEmail: string;

  constructor(
    config: ConfigService,
    @Optional()
    @InjectQueue(MAIL_QUEUE)
    private readonly mailQueue?: Queue<VerificationEmailJobData>,
  ) {
    const apiKey = config.getOrThrow<string>('RESEND_MAILER_API_KEY').trim();
    if (!apiKey) throw new Error('RESEND_MAILER_API_KEY is empty');

    const sender =
      config.get<string>('RESEND_AUTH_FROM_EMAIL')?.trim() ||
      config.getOrThrow<string>('RESEND_FROM_EMAIL').trim();
    if (!sender) throw new Error('Resend sender address is empty');
    this.authFromEmail = sender.replace(/^<([^<>]+)>$/, '$1');
    this.resend = new Resend(apiKey);
  }

  async sendVerificationEmail(email: string, verificationCode: string) {
    const data = { email, verificationCode };
    if (!this.mailQueue) return this.deliverVerificationEmail(data);

    return this.mailQueue.add(SEND_VERIFICATION_EMAIL_JOB, data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }

  // A worker must deliver directly so it doesn't enqueue the same job again.
  async deliverVerificationEmail({
    email,
    verificationCode,
  }: VerificationEmailJobData) {
    const { error } = await this.resend.emails.send({
      from: this.authFromEmail,
      to: email,
      subject: 'Settflix verification code',
      text: 'Your verification code is ' + verificationCode,
    });
    if (error)
      throw new ServiceUnavailableException(
        'Verification email delivery failed',
      );
  }
}
