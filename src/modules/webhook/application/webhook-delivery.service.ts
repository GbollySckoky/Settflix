import { createHmac } from 'node:crypto';
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { decryptWebhookSecret } from '../infrastructure/webhook-secrets.js';
import { ProcessWebhook } from './process-webhook.js';
import type { PaymentEvent } from '../domain/payment-event.js';
import { validateWebhookTarget } from '../infrastructure/webhook-target.js';

@Injectable()
export class WebhookDeliveryService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private working = false;
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly merchants: MerchantRepository,
    private readonly inbound: ProcessWebhook,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.drain(), 5000);
    this.timer.unref?.();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async drain() {
    if (this.working) return;
    this.working = true;
    try {
      for (let i = 0; i < 20; i++) if (!(await this.deliverNext())) break;
    } catch {
      /* A later poll retries database and network errors. */
    } finally {
      this.working = false;
    }
  }

  private async claim() {
    const now = new Date();
    return this.prisma.db.transaction(async (tx) => {
      const rows = await tx.orm.public.WebhookDelivery.where((delivery) =>
        delivery.status.in(['PENDING', 'RETRYING']),
      )
        .orderBy((delivery) => delivery.createdAt.asc())
        .limit(30)
        .forUpdate()
        .all();
      const row = rows.find(
        (candidate) =>
          !candidate.nextAttemptAt || candidate.nextAttemptAt <= now,
      );
      if (!row) return null;
      const attempts = row.attemptCount + 1;
      await tx.orm.public.WebhookDelivery.where({ id: row.id }).update({
        status: 'RETRYING',
        attemptCount: attempts,
        lastAttemptAt: now,
        nextAttemptAt: new Date(now.getTime() + 120_000),
      });
      return { ...row, attemptCount: attempts };
    });
  }

  private async deliverNext() {
    const delivery = await this.claim();
    if (!delivery) return false;
    try {
      const endpoint =
        await this.prisma.db.orm.public.MerchantWebhookEndpoint.where({
          id: delivery.endpointId,
        }).first();
      const event = await this.prisma.db.orm.public.WebhookEvent.where({
        id: delivery.webhookEventId,
      }).first();
      if (!endpoint || !endpoint.isActive || !event)
        throw new Error('Webhook endpoint or event is unavailable');
      const body = JSON.stringify(event.payload);
      await validateWebhookTarget(endpoint.url);
      const secret = decryptWebhookSecret(
        this.config,
        endpoint.secretEncrypted,
      );
      const signature = createHmac('sha256', secret).update(body).digest('hex');
      const response = await fetch(endpoint.url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
          'content-type': 'application/json',
          'x-settlix-event-id': event.id,
          'x-settlix-event': event.eventType,
          'x-settlix-signature': `sha256=${signature}`,
        },
        body,
      });
      if (!response.ok)
        throw new Error(`Merchant endpoint returned HTTP ${response.status}`);
      await this.prisma.db.orm.public.WebhookDelivery.where({
        id: delivery.id,
      }).update({
        status: 'DELIVERED',
        responseStatus: response.status,
        deliveredAt: new Date(),
        nextAttemptAt: null,
        lastError: null,
      });
    } catch (error) {
      const status = delivery.attemptCount >= 8 ? 'FAILED' : 'RETRYING';
      const backoffMs = Math.min(
        60 * 60_000,
        10_000 * 2 ** (delivery.attemptCount - 1),
      );
      await this.prisma.db.orm.public.WebhookDelivery.where({
        id: delivery.id,
      }).update({
        status,
        nextAttemptAt:
          status === 'FAILED' ? null : new Date(Date.now() + backoffMs),
        lastError:
          error instanceof Error
            ? error.message.slice(0, 500)
            : 'Delivery failed',
      });
    }
    return true;
  }

  private async owner(userId: string, merchantId: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage webhook deliveries',
      );
  }
  async list(userId: string, merchantId: string) {
    await this.owner(userId, merchantId);
    return this.prisma.db.orm.public.WebhookDelivery.where({ merchantId })
      .orderBy((delivery) => delivery.createdAt.desc())
      .limit(100)
      .all();
  }
  async retry(userId: string, merchantId: string, id: string) {
    await this.owner(userId, merchantId);
    const row = await this.prisma.db.orm.public.WebhookDelivery.where({
      merchantId,
      id,
    }).first();
    if (!row) throw new NotFoundException('Webhook delivery not found');
    if (row.status === 'DELIVERED') return row;
    if (row.status !== 'FAILED')
      throw new ConflictException(
        'Only a failed webhook delivery can be manually retried',
      );
    await this.prisma.db.orm.public.WebhookDelivery.where({
      merchantId,
      id,
    }).update({
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: null,
      lastError: null,
    });
    void this.drain();
    return { ...row, status: 'PENDING', attemptCount: 0 };
  }
  async listEvents(userId: string, merchantId: string) {
    await this.owner(userId, merchantId);
    return this.prisma.db.orm.public.WebhookEvent.where({ merchantId })
      .orderBy((event) => event.receivedAt.desc())
      .limit(100)
      .all();
  }
  async retryIncoming(userId: string, merchantId: string, id: string) {
    await this.owner(userId, merchantId);
    const event = await this.prisma.db.orm.public.WebhookEvent.where({
      merchantId,
      id,
      direction: 'INCOMING',
    }).first();
    if (!event) throw new NotFoundException('Incoming webhook event not found');
    if (event.status !== 'FAILED')
      throw new ConflictException(
        'Only a failed incoming webhook event can be retried',
      );
    const payload = event.payload as {
      gateway?: PaymentEvent['gateway'];
      reference?: string;
      eventType?: string;
      providerReference?: string | null;
    };
    if (!payload.gateway || !payload.reference || !payload.eventType)
      throw new NotFoundException('Webhook event cannot be retried');
    await this.prisma.db.orm.public.WebhookEvent.where({
      merchantId,
      id,
    }).update({ status: 'RECEIVED' });
    await this.inbound.execute({
      gateway: payload.gateway,
      reference: payload.reference,
      eventType: payload.eventType,
      ...(payload.providerReference
        ? { providerReference: payload.providerReference }
        : {}),
      webhookEventId: id,
    });
    return this.prisma.db.orm.public.WebhookEvent.where({
      merchantId,
      id,
    }).first();
  }
}
