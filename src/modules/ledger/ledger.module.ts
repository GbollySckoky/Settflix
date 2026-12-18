import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { LedgerRepository } from './domain/repositories/ledger.repository.js';
import { PrismaLedgerRepository } from './infrastructure/repositories/prisma-ledger.repository.js';
import { LedgerController } from './presentation/controllers/ledger.controller.js';
import { LedgerService } from './application/ledger.service.js';
@Module({
  imports: [MerchantModule, PrismaModule],
  controllers: [LedgerController],
  providers: [
    LedgerService,
    { provide: LedgerRepository, useClass: PrismaLedgerRepository },
  ],
  exports: [LedgerRepository],
})
export class LedgerModule {}
