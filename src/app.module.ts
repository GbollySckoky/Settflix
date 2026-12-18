import { WebhookModule } from './modules/webhook/webhook.module.js';
import { PaymentModule } from './modules/payment/payment.module.js';
import { LedgerModule } from './modules/ledger/ledger.module.js';
import { MerchantProviderModule } from './modules/merchantProvider/merchant-provider.module.js';
import { CustomerModule } from './modules/customer/customer.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { MerchantModule } from './modules/merchant/merchant.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    MerchantModule,
    CustomerModule,
    MerchantProviderModule,
    PaymentModule,
    LedgerModule,
    WebhookModule.register(),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
