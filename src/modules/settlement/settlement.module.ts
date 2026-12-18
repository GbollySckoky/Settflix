import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
import { Module } from '@nestjs/common';
import { PaymentModule } from '../payment/payment.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { SettlementService } from './application/settlement.service.js';
import { SettlementRepository } from './domain/settlement.js';
import { PrismaSettlementRepository } from './infrastructure/prisma-settlement.repository.js';
import { SettlementController } from './presentation/settlement.controller.js';
@Module({
  imports: [configuredMailModule, PrismaModule, PaymentModule, MerchantModule],
  controllers: [SettlementController],
  providers: [
    SettlementService,
    { provide: SettlementRepository, useClass: PrismaSettlementRepository },
  ],
})
export class SettlementModule {}
