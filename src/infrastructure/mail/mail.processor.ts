import { TransactionMail } from './transaction-mail.js';
// PROCESSOR EXECUTES THE QUEUED JOBS. Worker (mail.processor.ts) — picks up jobs and executes your process() method.
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { UnrecoverableError, type Job } from 'bullmq';
import { isEmail, isUUID } from 'class-validator';
import { MailService } from './mail.service.js';
import {
  STAFF_INVITE,
  MAIL_QUEUE,
  SEND_VERIFICATION_EMAIL_JOB,
  type MailJobData,
  PAYMENT_MAIL,
  REFUND_MAIL,
  SETTLEMENT_MAIL,
} from './mail.queue.js';

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  constructor(
    private readonly mail: MailService,
    private readonly transactions: TransactionMail,
  ) {
    super();
  }

  async process(job: Pick<Job<MailJobData>, 'name' | 'data'>) {
    if (!job.data || typeof job.data !== 'object')
      throw new UnrecoverableError('Invalid mail job');
    if ('token' in job.data) {
      if (
        job.name !== STAFF_INVITE ||
        !isEmail(job.data.email) ||
        !isUUID(job.data.id) ||
        typeof job.data.token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(job.data.token)
      )
        throw new UnrecoverableError('Invalid staff invite');
      return this.mail.deliverStaffInvite(job.data);
    }
    if ('kind' in job.data) {
      const { kind, id, merchantId, status } = job.data;
      if (
        job.name !== kind ||
        !isUUID(id) ||
        !isUUID(merchantId) ||
        !(
          (kind === PAYMENT_MAIL && ['success', 'failed'].includes(status)) ||
          (kind === REFUND_MAIL && ['processed', 'failed'].includes(status)) ||
          (kind === SETTLEMENT_MAIL &&
            ['pending', 'reported_received', 'discrepancy'].includes(status))
        )
      )
        throw new UnrecoverableError('Invalid transaction mail job');
      return this.transactions.deliver(job.data);
    }
    if (job.name !== SEND_VERIFICATION_EMAIL_JOB)
      throw new UnrecoverableError('Unsupported mail job');
    const { email, verificationCode } = job.data ?? {};
    if (
      !isEmail(email) ||
      typeof verificationCode !== 'string' ||
      !/^\d{6}$/.test(verificationCode)
    ) {
      throw new UnrecoverableError('Invalid verification email data');
    }

    // Let BullMQ retry delivery failures according to the producer's backoff.
    await this.mail.deliverVerificationEmail({ email, verificationCode });
  }
}
