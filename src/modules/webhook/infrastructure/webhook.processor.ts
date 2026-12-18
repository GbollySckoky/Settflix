import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { ProcessWebhook } from '../application/process-webhook.js';
import type { PaymentEvent } from '../domain/payment-event.js';
export const WEBHOOK_QUEUE = 'payment-webhooks';
@Processor(WEBHOOK_QUEUE)
export class WebhookProcessor extends WorkerHost {
  constructor(private readonly handler: ProcessWebhook) {
    super();
  }
  async process(job: Job<PaymentEvent>) {
    await this.handler.execute(job.data);
  }
}
