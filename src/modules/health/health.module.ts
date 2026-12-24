import { Redis } from 'ioredis';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { Module } from '@nestjs/common';
import { HealthController } from './presentation/controller/health.controller.js';
import { HealthService } from './domain/health.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        const url = process.env.REDIS_URL?.trim();
        if (!url) return null;
        return new Redis(url, {
          lazyConnect: true,
          connectTimeout: 2000,
          commandTimeout: 2500,
          maxRetriesPerRequest: 1,
        });
      },
    },
  ],
  exports: [HealthService],
})
export class HealthModule {}
