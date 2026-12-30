import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { afterEach, expect, it, vi } from 'vitest';
import { MAIL_QUEUE, SEND_VERIFICATION_EMAIL_JOB } from './mail.queue.js';
import { MailService } from './mail.service.js';

const send = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));
afterEach(() => {
  vi.restoreAllMocks();
  send.mockReset();
});

async function setup(sender: string, add?: ReturnType<typeof vi.fn>) {
  const values: Record<string, string> = {
    RESEND_MAILER_API_KEY: 'test-only',
    RESEND_FROM_EMAIL: '<default@example.com>',
    RESEND_AUTH_FROM_EMAIL: sender,
  };
  const module = await Test.createTestingModule({
    providers: [
      MailService,
      { provide: ConfigService, useValue: new ConfigService(values) },
      ...(add
        ? [{ provide: getQueueToken(MAIL_QUEUE), useValue: { add } }]
        : []),
    ],
  }).compile();
  return module.get(MailService);
}

it.each([
  ['  ', 'default@example.com'],
  ['Auth <auth@example.com>', 'Auth <auth@example.com>'],
])('chooses the sender for "%s"', async (sender, from) => {
  const service = await setup(sender);
  send.mockResolvedValue({ error: null });
  await service.sendVerificationEmail('user@example.com', '123456');
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      from,
      to: 'user@example.com',
      subject: 'Verify your email for Settlix',
      text: expect.stringContaining('expires in 10 minutes'),
      html: expect.stringContaining('123456'),
      attachments: [expect.objectContaining({ contentId: 'settlix-logo' })],
    }),
  );
});

it('fails delivery when Resend returns an error', async () => {
  const service = await setup('');
  send.mockResolvedValue({ error: { message: 'rejected' } });
  await expect(
    service.sendVerificationEmail('user@example.com', '123456'),
  ).rejects.toThrow('delivery failed');
});

it('queues once when BullMQ is available and delivers directly from the worker', async () => {
  const add = vi.fn();
  const service = await setup('', add);
  const data = { email: 'user@example.com', verificationCode: '123456' };
  await service.sendVerificationEmail(data.email, data.verificationCode);
  expect(add).toHaveBeenCalledWith(
    SEND_VERIFICATION_EMAIL_JOB,
    data,
    expect.objectContaining({ attempts: 3 }),
  );
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValue({ error: null });
  await service.deliverVerificationEmail(data);
  expect(send).toHaveBeenCalledOnce();
  expect(add).toHaveBeenCalledOnce();
});

it('logs the Resend rejection safely and keeps the invite response generic', async () => {
  const service = await setup('');
  const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  send.mockResolvedValue({
    error: {
      name: 'validation_error',
      statusCode: 403,
      message: 'You can only send testing emails to owner@example.com',
    },
  });
  await expect(
    service.sendStaffInvite({
      id: 'invite-id',
      email: 'staff@example.com',
      token: 'secret-token',
    }),
  ).rejects.toMatchObject({
    status: 503,
    message: 'Transaction email delivery failed',
  });
  expect(log).toHaveBeenCalledExactlyOnceWith({
    message: 'Resend email delivery failed',
    operation: 'staff-invite',
    statusCode: 403,
    errorCode: 'validation_error',
    reason: 'Testing sender restricted to the account email',
  });
});
