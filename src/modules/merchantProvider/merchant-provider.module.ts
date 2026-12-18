import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { MerchantProviderRepository } from './domain/repositories/merchant-provider.repository.js';
import { PrismaMerchantProviderRepository } from './infrastructure/repositories/prisma-merchant-provider.repository.js';
import { MerchantProviderController } from './presentation/controllers/merchant-provider.controller.js';
import { MerchantProviderService } from './application/merchant-provider.service.js';
@Module({
  imports: [MerchantModule, PrismaModule],
  controllers: [MerchantProviderController],
  providers: [
    MerchantProviderService,
    {
      provide: MerchantProviderRepository,
      useClass: PrismaMerchantProviderRepository,
    },
  ],
  exports: [MerchantProviderRepository],
})
export class MerchantProviderModule {}
