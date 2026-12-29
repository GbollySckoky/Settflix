import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { ApiKeyController } from './presentation/api-key.controller.js';
import { ApiKeyGuard } from './presentation/api-key.guard.js';
import { ApiKeyService } from './application/api-key.service.js';

@Module({
  imports: [PrismaModule, MerchantModule],
  controllers: [ApiKeyController],
  providers: [ApiKeyService, ApiKeyGuard],
  exports: [ApiKeyService, ApiKeyGuard],
})
export class ApiKeyModule {}
