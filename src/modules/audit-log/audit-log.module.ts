import { Module } from '@nestjs/common';
import { MerchantModule } from '../merchant/merchant.module.js';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AuditLogRepository } from './domain/audit-log.js';
import { PrismaAuditLogRepository } from './infrastructure/prisma-audit-log.repository.js';
import { AuditLogService } from './application/audit-log.service.js';
import { AuditLogController } from './presentation/audit-log.controller.js';
@Module({
  imports: [MerchantModule, PrismaModule],
  controllers: [AuditLogController],
  providers: [
    AuditLogService,
    { provide: AuditLogRepository, useClass: PrismaAuditLogRepository },
  ],
})
export class AuditLogModule {}
