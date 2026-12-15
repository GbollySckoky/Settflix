// PROCESSOR EXECUTES THE QUEUED JOBS. Worker (mail.processor.ts) — picks up jobs and executes your process() method.
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { UnrecoverableError, type Job } from 'bullmq';
import { isEmail } from 'class-validator';
import { MailService } from './mail.service.js';
import {
  MAIL_QUEUE,
  SEND_VERIFICATION_EMAIL_JOB,
  type VerificationEmailJobData,
} from './mail.queue.js';

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  constructor(private readonly mail: MailService) {
    super();
  }

  async process(job: Pick<Job<VerificationEmailJobData>, 'name' | 'data'>) {
    if (job.name !== SEND_VERIFICATION_EMAIL_JOB) {
      throw new UnrecoverableError('Unsupported mail job');
    }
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
