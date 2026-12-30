import { MerchantDashboardController } from './presentation/controller/merchant-dashboard.controller.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CreateMerchantUseCase } from './application/use-cases/create-merchant.use-case.js';
import { MerchantMemberUseCase } from './application/use-cases/merchant-member.use-case.js';
import { GetMerchantUseCase } from './application/use-cases/get-merchant.use-case.js';
import { MerchantRepository } from './domain/repository/merchant.repository.js';
import { PrismaMerchantRepository } from './infrastructure/repositories/prisma-merchant.repository.js';
import { MerchantController } from './presentation/controller/merchant.controller.js';

@Module({
  imports: [AuthModule, PrismaModule, configuredMailModule],
  exports: [MerchantRepository],
  controllers: [MerchantDashboardController, MerchantController],
  providers: [
    CreateMerchantUseCase,
    GetMerchantUseCase,
    MerchantMemberUseCase,
    { provide: MerchantRepository, useClass: PrismaMerchantRepository },
  ],
})
export class MerchantModule {}
