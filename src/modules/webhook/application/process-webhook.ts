import {
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { VerifyPaymentUseCase } from '../../payment/application/use-cases/verify-payment.use-case.js';
import type { PaymentEvent } from '../domain/payment-event.js';
@Injectable()
export class ProcessWebhook {
  constructor(
    private readonly verify: VerifyPaymentUseCase,
    @Optional() private readonly prisma?: PrismaService,
  ) {}
  async execute(event: PaymentEvent) {
    if (event.webhookEventId && this.prisma)
      await this.prisma.db.orm.public.WebhookEvent.where({
        id: event.webhookEventId,
      }).update({ status: 'PROCESSING' });
    try {
      const result = await this.verify.fromWebhook(
        event.gateway,
        event.reference,
        event.providerReference,
      );
      // A gateway may notify us before its verification API reflects the charge.
      if (result?.status === 'pending')
        throw new ServiceUnavailableException('Payment verification pending');
      if (event.webhookEventId && this.prisma)
        await this.prisma.db.orm.public.WebhookEvent.where({
          id: event.webhookEventId,
        }).update({ status: 'PROCESSED', processedAt: new Date() });
    } catch (error) {
      if (event.webhookEventId && this.prisma)
        await this.prisma.db.orm.public.WebhookEvent.where({
          id: event.webhookEventId,
        }).update({ status: 'FAILED' });
      throw error;
    }
  }
}
