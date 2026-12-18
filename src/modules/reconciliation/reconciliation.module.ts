import { Module } from '@nestjs/common';
import { PaymentModule } from '../payment/payment.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { ReconciliationService } from './application/reconciliation.service.js';
import { ReconciliationRepository } from './domain/reconciliation.js';
import { PrismaReconciliationRepository } from './infrastructure/prisma-reconciliation.repository.js';
import { ReconciliationController } from './presentation/reconciliation.controller.js';
@Module({
  imports: [PrismaModule, PaymentModule, GatewayModule],
  controllers: [ReconciliationController],
  providers: [
    ReconciliationService,
    {
      provide: ReconciliationRepository,
      useClass: PrismaReconciliationRepository,
    },
  ],
})
export class ReconciliationModule {}
