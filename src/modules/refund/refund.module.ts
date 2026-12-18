import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
import { Module } from '@nestjs/common';
import { PaymentModule } from '../payment/payment.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { RefundService } from './application/refund.service.js';
import { RefundRepository } from './domain/refund.repository.js';
import { PrismaRefundRepository } from './infrastructure/prisma-refund.repository.js';
import { RefundController } from './presentation/refund.controller.js';
@Module({
  imports: [
    configuredMailModule,
    PrismaModule,
    PaymentModule,
    MerchantModule,
    GatewayModule,
  ],
  controllers: [RefundController],
  providers: [
    RefundService,
    { provide: RefundRepository, useClass: PrismaRefundRepository },
  ],
})
export class RefundModule {}
