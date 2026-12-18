import { Module, type DynamicModule } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { PaymentModule } from '../payment/payment.module.js';
import { WebhookController } from './presentation/webhook.controller.js';
import { WebhookSignature } from './infrastructure/webhook-signature.js';
import { ProcessWebhook } from './application/process-webhook.js';
import { ReceiveWebhook } from './application/receive-webhook.js';
import {
  WEBHOOK_QUEUE,
  WebhookProcessor,
} from './infrastructure/webhook.processor.js';

@Module({
  imports: [ConfigModule, PaymentModule],
  controllers: [WebhookController],
  providers: [WebhookSignature, ProcessWebhook, ReceiveWebhook],
})
export class WebhookModule {
  static register(redisUrl = process.env.REDIS_URL?.trim()): DynamicModule {
    if (!redisUrl) return { module: WebhookModule };
    return {
      module: WebhookModule,
      imports: [
        BullModule.registerQueue({
          name: WEBHOOK_QUEUE,
          connection: { url: redisUrl },
        }),
      ],
      providers: [WebhookProcessor],
    };
  }
}
