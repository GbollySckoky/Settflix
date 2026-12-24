import { expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { HealthService } from './health.service.js';

it('executes the database probe and reports failed queries as down', async () => {
  const prisma = new PrismaService();
  const toArray = vi
    .fn()
    .mockResolvedValueOnce([{ ok: 1 }])
    .mockRejectedValueOnce(new Error('offline'));
  const query = vi.fn(() => ({ toArray }));
  const service = new HealthService(
    { db: { raw: prisma.db.raw, query } } as unknown as PrismaService,
    {} as Redis,
  );
  expect(await service.checkDatabase()).toBe(true);
  expect(await service.checkDatabase()).toBe(false);
  expect(query).toHaveBeenCalledTimes(2);
});
