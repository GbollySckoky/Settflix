import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { IncomingHttpHeaders } from 'node:http';
import { createHash } from 'node:crypto';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { paymentEvent, type PaymentEvent } from '../domain/payment-event.js';
import { WebhookSignature } from '../infrastructure/webhook-signature.js';
import { WEBHOOK_QUEUE } from '../infrastructure/webhook.processor.js';
import { ProcessWebhook } from './process-webhook.js';

@Injectable()
export class ReceiveWebhook {
  constructor(
    private readonly signatures: WebhookSignature,
    private readonly handler: ProcessWebhook,
    @Optional()
    @InjectQueue(WEBHOOK_QUEUE)
    private readonly queue?: Queue<PaymentEvent>,
  ) {}
  async execute(
    gateway: PaymentGateway,
    headers: IncomingHttpHeaders,
    body?: Buffer,
  ) {
    if (!body?.length)
      throw new BadRequestException('Expected JSON webhook body');
    this.signatures.check(gateway, headers, body);
    let event: PaymentEvent | null;
    try {
      event = paymentEvent(gateway, JSON.parse(body.toString('utf8')));
    } catch {
      throw new BadRequestException('Invalid webhook data');
    }
    if (!event) return { received: true };
    if (this.queue) {
      try {
        await this.queue.add('verify', event, {
          jobId: createHash('sha256')
            .update(gateway)
            .update(body)
            .digest('hex'),
          attempts: 8,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: { age: 86400, count: 10000 },
          removeOnFail: 1000,
        });
      } catch {
        throw new ServiceUnavailableException('Webhook queue unavailable');
      }
    } else await this.handler.execute(event);
    return { received: true };
  }
}
