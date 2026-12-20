import { DashboardStore } from './dashboard-store.js';
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService, DashboardStore],
  exports: [PrismaService, DashboardStore],
})
export class PrismaModule {}
