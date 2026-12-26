import { isEmail } from 'class-validator';
import type { MailMessage } from './mail.queue.js';
// adds jobs to the queue.
import {
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { Resend } from 'resend';
import {
  STAFF_INVITE,
  type StaffInviteJob,
  MAIL_QUEUE,
  SEND_VERIFICATION_EMAIL_JOB,
  type VerificationEmailJobData,
} from './mail.queue.js';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend;
  private readonly authFromEmail: string;
  private readonly fromEmail: string;

  constructor(
    config: ConfigService,
    @Optional()
    @InjectQueue(MAIL_QUEUE)
    private readonly mailQueue?: Queue<
      VerificationEmailJobData | StaffInviteJob
    >,
  ) {
    const apiKey = config.getOrThrow<string>('RESEND_MAILER_API_KEY').trim();
    if (!apiKey) throw new Error('RESEND_MAILER_API_KEY is empty');

    const sender =
      config.get<string>('RESEND_AUTH_FROM_EMAIL')?.trim() ||
      config.getOrThrow<string>('RESEND_FROM_EMAIL').trim();
    if (!sender) throw new Error('Resend sender address is empty');
    this.authFromEmail = sender.replace(/^<([^<>]+)>$/, '$1');
    this.fromEmail = (
      config.get<string>('RESEND_FROM_EMAIL')?.trim() || this.authFromEmail
    ).replace(/^<([^<>]+)>$/, '$1');
    this.resend = new Resend(apiKey);
  }

  async sendStaffInvite(data: StaffInviteJob) {
    if (!this.mailQueue) return this.deliverStaffInvite(data);
    return this.mailQueue.add(STAFF_INVITE, data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
  async deliverStaffInvite({ id, email, token }: StaffInviteJob) {
    await this.deliverMessage(
      {
        email,
        subject: 'Settlix staff invitation',
        text: [
          'Use this invitation token on the Settlix staff signup page within 24 hours:',
          token,
          'If you did not expect this invitation, ignore this message.',
        ].join('\n'),
      },
      'staff-invite-' + id,
    );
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

  async deliverMessage(
    { email, subject, text }: MailMessage,
    idempotencyKey: string,
  ) {
    if (!isEmail(email) || /[\r\n]/.test(email + subject))
      throw new ServiceUnavailableException('Invalid transactional email');
    const { error } = await this.resend.emails.send(
      { from: this.fromEmail, to: email, subject, text },
      { idempotencyKey },
    );
    if (error) {
      // Resend messages can contain addresses and submitted values.
      const reason = /only send testing emails/i.test(error.message)
        ? 'Testing sender restricted to the account email'
        : /domain.*not verified/i.test(error.message)
          ? 'Sender domain is unverified'
          : undefined;
      this.logger.error({
        message: 'Resend email delivery failed',
        operation: idempotencyKey.startsWith('staff-invite-')
          ? 'staff-invite'
          : 'transactional',
        statusCode: error.statusCode,
        errorCode: error.name,
        reason,
      });
      throw new ServiceUnavailableException(
        'Transaction email delivery failed',
      );
    }
  }
}
