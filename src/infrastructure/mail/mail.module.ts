import { PrismaModule } from '../database/prisma.module.js';
import { PaymentMailer } from './payment-mailer.js';
import { RefundMailer } from './refund-mailer.js';
import { SettlementMailer } from './settlement-mailer.js';
import { TransactionMail } from './transaction-mail.js';
import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { MAIL_QUEUE } from './mail.queue.js';
import { MailProcessor } from './mail.processor.js';
import { MailService } from './mail.service.js';

@Module({
  imports: [ConfigModule, PrismaModule],
  providers: [
    MailService,
    TransactionMail,
    PaymentMailer,
    RefundMailer,
    SettlementMailer,
  ],
  exports: [MailService, TransactionMail],
})
export class MailModule {
  static register(redisUrl = process.env.REDIS_URL?.trim()): DynamicModule {
    if (!redisUrl) return { module: MailModule };
    return {
      module: MailModule,
      imports: [
        BullModule.registerQueue({
          name: MAIL_QUEUE,
          connection: { url: redisUrl },
        }),
      ],
      providers: [MailProcessor],
    };
  }
}

// Share a single queue and processor across every feature module.
export const configuredMailModule = MailModule.register();
