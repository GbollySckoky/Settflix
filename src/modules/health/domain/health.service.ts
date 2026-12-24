import { Injectable, Inject, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

@Injectable()
export class HealthService implements OnModuleDestroy {
  constructor(
    private readonly prisma: PrismaService,

    @Inject('REDIS_CLIENT')
    private readonly redis: Redis | null,
  ) {}

  onModuleDestroy() {
    this.redis?.disconnect();
  }

  // Checks whether the database is reachable and can execute queries.
  async checkDatabase(): Promise<boolean> {
    try {
      const { db } = this.prisma;
      const plan = db.raw.sql`SELECT 1 AS ok`
        .returnsRow({ ok: 'pg/int4@1' })
        .build();
      const [row] = await db.query(plan).toArray();
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  // Checks whether Redis is reachable and responds to PING.
  async checkRedis(): Promise<boolean> {
    try {
      if (!this.redis) return false;
      const response = await this.redis.ping();

      return response === 'PONG';
    } catch {
      return false;
    }
  }

  // Checks your Node.js application's memory usage.
  checkMemory() {
    const memory = process.memoryUsage();

    return {
      heapUsed: Math.round(memory.heapUsed / 1024 / 1024), //Memory currently used by JavaScript objects.
      heapTotal: Math.round(memory.heapTotal / 1024 / 1024), // Total memory allocated to the JavaScript heap.
      rss: Math.round(memory.rss / 1024 / 1024), // Total physical memory occupied by the Node.js process
    };
  }

  // Combines database, Redis and application information into a single health report.
  async checkHealth() {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    const isHealthy = database && redis;

    return {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      port: process.env.PORT,
      pid: process.pid,

      services: {
        database: database ? 'up' : 'down',
        redis: redis ? 'up' : 'down',
      },

      memoryMB: this.checkMemory(),
    };
  }
}
