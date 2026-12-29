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
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { PaymentAttemptRepository } from '../../payment/domain/repository/payment-attempt.repository.js';
import { isUniqueViolation } from '../../../infrastructure/database/unique-violation.js';
import { Inject } from '@nestjs/common';

@Injectable()
export class ReceiveWebhook {
  constructor(
    private readonly signatures: WebhookSignature,
    private readonly handler: ProcessWebhook,
    @Optional()
    @InjectQueue(WEBHOOK_QUEUE)
    private readonly queue?: Queue<PaymentEvent>,
    @Optional()
    @Inject(PaymentAttemptRepository)
    private readonly attempts?: PaymentAttemptRepository,
    @Optional() private readonly prisma?: PrismaService,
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
    if (!this.attempts || !this.prisma) {
      const fallbackEvent = {
        gateway: event.gateway,
        reference: event.reference,
        ...(event.providerReference
          ? { providerReference: event.providerReference }
          : {}),
      } as PaymentEvent;
      if (this.queue) {
        try {
          await this.queue.add('verify', fallbackEvent, {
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
      } else await this.handler.execute(fallbackEvent);
      return { received: true };
    }
    const target = await this.attempts.findWebhookTarget(
      gateway,
      event.reference,
    );
    if (!target) return { received: true };
    const dedupeKey = createHash('sha256')
      .update(gateway)
      .update(body)
      .digest('hex');
    let saved;
    try {
      saved = await this.prisma.db.orm.public.WebhookEvent.create({
        merchantId: target.merchantId,
        direction: 'INCOMING',
        eventType: event.eventType,
        gateway,
        reference: event.reference,
        dedupeKey,
        payload: {
          gateway,
          reference: event.reference,
          eventType: event.eventType,
          providerReference: event.providerReference ?? null,
        },
        status: 'RECEIVED',
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      saved = await this.prisma.db.orm.public.WebhookEvent.where({
        merchantId: target.merchantId,
        dedupeKey,
      }).first();
      if (!saved) throw error;
      if (saved.status === 'PROCESSED') return { received: true };
    }
    const queuedEvent = { ...event, webhookEventId: saved.id };
    if (this.queue) {
      try {
        await this.queue.add('verify', queuedEvent, {
          jobId: saved.id,
          attempts: 8,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: { age: 86400, count: 10000 },
          removeOnFail: 1000,
        });
      } catch {
        throw new ServiceUnavailableException('Webhook queue unavailable');
      }
    } else await this.handler.execute(queuedEvent);
    return { received: true };
  }
}
