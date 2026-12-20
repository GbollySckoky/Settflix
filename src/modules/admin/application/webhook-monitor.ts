import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { WEBHOOK_QUEUE } from '../../webhook/infrastructure/webhook.processor.js';
import type { PaymentEvent } from '../../webhook/domain/payment-event.js';
import {
  pageBounds,
  Page,
  type Pagination,
} from '../../../common/pagination.js';

@Injectable()
export class WebhookMonitor {
  constructor(private readonly modules: ModuleRef) {}
  private queue() {
    if (!process.env.REDIS_URL?.trim()) return null;
    return this.modules.get<Queue<PaymentEvent>>(getQueueToken(WEBHOOK_QUEUE), {
      strict: false,
    });
  }
  async jobs(
    filters: Pagination & {
      state?: 'failed' | 'completed' | 'active' | 'delayed' | 'waiting';
    },
  ) {
    const queue = this.queue();
    const bounds = pageBounds(filters);
    if (!queue) return { mode: 'inline', historyAvailable: false };
    const state = filters.state ?? 'failed';
    const [counts, jobs] = await Promise.all([
      queue.getJobCounts('failed', 'completed', 'active', 'delayed', 'waiting'),
      queue.getJobs(
        [state],
        bounds.offset,
        bounds.offset + bounds.limit - 1,
        false,
      ),
    ]);
    return {
      mode: 'queued',
      state,
      counts,
      ...new Page(
        jobs.map((job) => ({
          id: job.id,
          gateway: job.data.gateway,
          reference: job.data.reference,
          attempts: job.attemptsMade,
          receivedAt: new Date(job.timestamp),
        })),
        counts[state] ?? 0,
        bounds,
      ),
    };
  }
  async retry(id: string) {
    const job = await this.queue()?.getJob(id);
    if (!job || job.name !== 'verify')
      throw new NotFoundException('Webhook job not found');
    if ((await job.getState()) !== 'failed')
      throw new ConflictException('Only failed jobs can be retried');
    await job.retry('failed');
    return { id, queued: true };
  }
}
