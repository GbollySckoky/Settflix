import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module.js';
import { AdminAuthService } from './application/admin-auth.service.js';
import { AdminAuthController } from './presentation/admin-auth.controller.js';
import { AdminJwtGuard } from './presentation/admin-jwt.guard.js';
import { Module } from '@nestjs/common';

import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { AdminController } from './presentation/admin.controller.js';
import { PlatformAdminGuard } from './presentation/platform-admin.guard.js';
import { AdminService } from './application/admin.service.js';
import { AdminRepository } from './domain/admin.repository.js';
import { PrismaAdminRepository } from './infrastructure/prisma-admin.repository.js';

@Module({
  imports: [PrismaModule, AuthModule, ConfigModule, JwtModule.register({})],
  controllers: [AdminController, AdminAuthController],
  providers: [
    AdminAuthService,
    AdminJwtGuard,
    PlatformAdminGuard,
    AdminService,
    { provide: AdminRepository, useClass: PrismaAdminRepository },
  ],
})
export class AdminModule {}
