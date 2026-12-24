import { it, expect, vi } from 'vitest';
import { WebhookMonitor } from './webhook-monitor.js';
import type { ModuleRef } from '@nestjs/core';
it('reports inline mode and limits manual retries to failed verification jobs', async () => {
  const job = {
    name: 'verify',
    id: 'id',
    data: { gateway: 'paystack', reference: 'r', private: 'secret' },
    attemptsMade: 8,
    timestamp: 1,
    getState: vi.fn().mockResolvedValue('completed'),
    retry: vi.fn(),
  };
  const queue = {
    getJob: async () => job,
    getJobs: async () => [job],
    getJobCounts: async () => ({ failed: 1 }),
  };
  const monitor = new WebhookMonitor({
    get: () => queue,
  } as unknown as ModuleRef);
  try {
    vi.stubEnv('REDIS_URL', '');
    expect(await monitor.jobs({})).toMatchObject({
      mode: 'inline',
      historyAvailable: false,
    });
    vi.stubEnv('REDIS_URL', 'redis://localhost');
    const result = await monitor.jobs({});
    expect(JSON.stringify(result)).not.toContain('secret');
    await expect(monitor.retry('id')).rejects.toThrow('Only failed');
    job.getState.mockResolvedValue('failed');
    await monitor.retry('id');
    expect(job.retry).toHaveBeenCalledExactlyOnceWith('failed');
  } finally {
    vi.unstubAllEnvs();
  }
});
