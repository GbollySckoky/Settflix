import { Module } from '@nestjs/common';

import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AdminController } from './presentation/admin.controller.js';
import { PlatformAdminGuard } from './presentation/platform-admin.guard.js';
import { AdminService } from './application/admin.service.js';
import { AdminRepository } from './domain/admin.repository.js';
import { PrismaAdminRepository } from './infrastructure/prisma-admin.repository.js';

@Module({
  imports: [PrismaModule],
  controllers: [AdminController],
  providers: [
    PlatformAdminGuard,
    AdminService,
    { provide: AdminRepository, useClass: PrismaAdminRepository },
  ],
})
export class AdminModule {}
