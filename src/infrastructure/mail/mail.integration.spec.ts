import { PrismaService } from '../database/prisma.service.js';
import { TransactionMail } from './transaction-mail.js';
import { PaymentMailer } from './payment-mailer.js';
import { PAYMENT_MAIL } from './mail.queue.js';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { expect, it, vi } from 'vitest';
import { MailModule } from './mail.module.js';
import { MailService } from './mail.service.js';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomInt, randomUUID } from 'node:crypto';

const send = vi.hoisted(() => vi.fn().mockResolvedValue({ error: null }));
vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

it.runIf(process.env.TEST_LOCAL_REDIS === '1')(
  'consumes a verification job on isolated Redis',
  async () => {
    const port = randomInt(49000, 61000);
    const password = randomUUID();
    const redis = spawn('redis-server', [
      '--bind',
      '127.0.0.1',
      '--port',
      String(port),
      '--requirepass',
      password,
      '--save',
      '',
      '--appendonly',
      'no',
    ]);
    try {
      await new Promise<void>((resolve, reject) => {
        redis.on('error', reject);
        redis.stdout.on('data', (chunk) => {
          if (String(chunk).includes('Ready to accept connections')) resolve();
        });
        redis.on('exit', () => reject(new Error('Test Redis failed to start')));
      });
      const module = await Test.createTestingModule({
        imports: [
          MailModule.register('redis://:' + password + '@127.0.0.1:' + port),
        ],
      })
        .overrideProvider(PrismaService)
        .useValue({})
        .overrideProvider(PaymentMailer)
        .useValue({
          messages: async () => [
            {
              email: 'guest@example.com',
              subject: 'Receipt',
              text: 'Payment successful',
            },
          ],
        })
        .overrideProvider(ConfigService)
        .useValue(
          new ConfigService({
            RESEND_MAILER_API_KEY: 'test',
            RESEND_FROM_EMAIL: 'sender@example.com',
          }),
        )
        .compile();
      try {
        await module.init();
        const job = await module
          .get(MailService)
          .sendVerificationEmail('test@example.com', '012345');
        expect(job?.id).toBeTruthy();
        await vi.waitFor(() => expect(send).toHaveBeenCalledOnce(), {
          timeout: 3000,
        });
        const data = {
          kind: PAYMENT_MAIL,
          merchantId: randomUUID(),
          id: randomUUID(),
          status: 'success',
        } as const;
        const transactions = module.get(TransactionMail);
        await transactions.notify(data);
        await transactions.notify(data);
        await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2), {
          timeout: 3000,
        });
        expect(send).toHaveBeenLastCalledWith(
          expect.objectContaining({ to: 'guest@example.com' }),
          expect.objectContaining({ idempotencyKey: expect.any(String) }),
        );
      } finally {
        await module.close();
      }
    } finally {
      if (redis.pid && redis.exitCode === null) {
        const stopped = once(redis, 'exit');
        redis.kill();
        await stopped;
      }
    }
  },
  10000,
);
