import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { RoutingRuleRepository } from './domain/routing-rule.repository.js';
import { PrismaRoutingRuleRepository } from './infrastructure/prisma-routing-rule.repository.js';
import { RoutingRuleService } from './application/routing-rule.service.js';
import { RoutingRuleController } from './presentation/routing-rule.controller.js';

@Module({
  imports: [PrismaModule, MerchantModule],
  controllers: [RoutingRuleController],
  providers: [
    RoutingRuleService,
    { provide: RoutingRuleRepository, useClass: PrismaRoutingRuleRepository },
  ],
  exports: [RoutingRuleRepository],
})
export class RoutingModule {}
