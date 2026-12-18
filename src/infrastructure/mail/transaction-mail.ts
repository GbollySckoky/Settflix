import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { createHash } from 'node:crypto';
import {
  MAIL_QUEUE,
  PAYMENT_MAIL,
  REFUND_MAIL,
  SETTLEMENT_MAIL,
  type TransactionMailJob,
} from './mail.queue.js';
import { MailService } from './mail.service.js';
import { PaymentMailer } from './payment-mailer.js';
import { RefundMailer } from './refund-mailer.js';
import { SettlementMailer } from './settlement-mailer.js';

function eventKey(job: TransactionMailJob) {
  return createHash('sha256')
    .update(JSON.stringify([job.kind, job.merchantId, job.id, job.status]))
    .digest('hex');
}
@Injectable()
export class TransactionMail {
  private readonly logger = new Logger(TransactionMail.name);
  constructor(
    private readonly mail: MailService,
    private readonly payments: PaymentMailer,
    private readonly refunds: RefundMailer,
    private readonly settlements: SettlementMailer,
    @Optional()
    @InjectQueue(MAIL_QUEUE)
    private readonly queue?: Queue<TransactionMailJob>,
  ) {}

  // Called after the financial transaction commits. Delivery failures must not trigger another charge.
  async notify(job: TransactionMailJob) {
    try {
      if (!this.queue) {
        await this.deliver(job);
        return;
      }
      await this.queue.add(job.kind, job, {
        jobId: eventKey(job),
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 86400, count: 10000 },
        removeOnFail: 1000,
      });
    } catch {
      this.logger.error(
        'Could not dispatch ' + job.kind + ' event ' + eventKey(job),
      );
    }
  }
  async deliver(job: TransactionMailJob) {
    const messages = await this.messages(job);
    for (const message of messages) {
      const key = createHash('sha256')
        .update(eventKey(job))
        .update(message.email)
        .digest('hex');
      await this.mail.deliverMessage(message, key);
    }
  }
  private messages(job: TransactionMailJob) {
    switch (job.kind) {
      case PAYMENT_MAIL:
        return this.payments.messages(job);
      case REFUND_MAIL:
        return this.refunds.messages(job);
      case SETTLEMENT_MAIL:
        return this.settlements.messages(job);
    }
  }
}
