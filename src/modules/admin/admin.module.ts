import { WebhookMonitor } from './application/webhook-monitor.js';
import { HealthModule } from '../health/health.module.js';
import { HealthDetailsController } from '../health/presentation/controller/health-details.controller.js';
import { Pool } from 'pg';
import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
import { StaffController } from './presentation/staff.controller.js';
import { StaffService } from './application/staff.service.js';
import { StaffStore } from './infrastructure/staff-store.js';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';

import { AdminAuthService } from './application/admin-auth.service.js';
import { AdminAuthController } from './presentation/admin-auth.controller.js';
import { AdminJwtGuard } from './presentation/admin-jwt.guard.js';
import { DashboardController } from './presentation/dashboard.controller.js';
import { Module } from '@nestjs/common';

import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AdminController } from './presentation/admin.controller.js';
import { PlatformAdminGuard } from './presentation/platform-admin.guard.js';
import { AdminService } from './application/admin.service.js';
import { AdminRepository } from './domain/admin.repository.js';
import { PrismaAdminRepository } from './infrastructure/prisma-admin.repository.js';

@Module({
  imports: [
    HealthModule,
    configuredMailModule,
    PrismaModule,

    ConfigModule,
    JwtModule.register({}),
  ],
  controllers: [
    HealthDetailsController,
    DashboardController,
    StaffController,
    AdminController,
    AdminAuthController,
  ],
  providers: [
    WebhookMonitor,
    StaffService,
    {
      provide: StaffStore,
      useFactory: () =>
        new StaffStore(
          new Pool({ connectionString: process.env.DATABASE_URL, max: 3 }),
        ),
    },
    AdminAuthService,
    AdminJwtGuard,
    PlatformAdminGuard,
    AdminService,
    { provide: AdminRepository, useClass: PrismaAdminRepository },
  ],
})
export class AdminModule {}
