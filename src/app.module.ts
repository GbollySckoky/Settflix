import { HealthModule } from './modules/health/health.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuditLogModule } from './modules/audit-log/audit-log.module.js';
import { RefundModule } from './modules/refund/refund.module.js';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module.js';
import { SettlementModule } from './modules/settlement/settlement.module.js';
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
import { ApiKeyModule } from './modules/api-key/api-key.module.js';
import { RoutingModule } from './modules/routing/routing.module.js';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    AdminModule,
    AuthModule,
    MerchantModule,
    CustomerModule,
    MerchantProviderModule,
    PaymentModule,
    RefundModule,
    LedgerModule,
    AuditLogModule,
    ReconciliationModule,
    SettlementModule,
    WebhookModule.register(),
    ApiKeyModule,
    RoutingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
