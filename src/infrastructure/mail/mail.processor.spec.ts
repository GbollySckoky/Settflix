import { TransactionMail } from './transaction-mail.js';
import { Test } from '@nestjs/testing';
import { UnrecoverableError } from 'bullmq';
import { expect, it, vi } from 'vitest';
import { MailProcessor } from './mail.processor.js';
import { STAFF_INVITE, SEND_VERIFICATION_EMAIL_JOB } from './mail.queue.js';
import { MailService } from './mail.service.js';

const job = {
  name: SEND_VERIFICATION_EMAIL_JOB,
  data: { email: 'test@example.com', verificationCode: '012345' },
};

async function setup() {
  const deliverStaffInvite = vi.fn();
  const deliverVerificationEmail = vi.fn();
  const module = await Test.createTestingModule({
    providers: [
      MailProcessor,
      { provide: TransactionMail, useValue: {} },
      {
        provide: MailService,
        useValue: { deliverVerificationEmail, deliverStaffInvite },
      },
    ],
  }).compile();
  return {
    deliverStaffInvite,
    processor: module.get(MailProcessor),
    deliverVerificationEmail,
  };
}

it('delivers once without adding another job', async () => {
  const { processor, deliverVerificationEmail } = await setup();
  await processor.process(job);
  expect(deliverVerificationEmail).toHaveBeenCalledExactlyOnceWith(job.data);
});

it('propagates provider failures for retry', async () => {
  const { processor, deliverVerificationEmail } = await setup();
  const error = new Error('provider unavailable');
  deliverVerificationEmail.mockRejectedValue(error);
  await expect(processor.process(job)).rejects.toBe(error);
});

it.each([
  { ...job, name: 'unknown' },
  { ...job, data: { ...job.data, email: 'invalid' } },
  { ...job, data: { ...job.data, verificationCode: '123' } },
])(
  'rejects unsupported or malformed mail jobs without retrying',
  async (invalid) => {
    const { processor, deliverVerificationEmail } = await setup();
    await expect(processor.process(invalid)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
    expect(deliverVerificationEmail).not.toHaveBeenCalled();
  },
);

it('delivers staff invitations and rejects malformed tokens', async () => {
  const { processor, deliverStaffInvite } = await setup();
  const data = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'staff@example.com',
    token: 'a'.repeat(64),
  };
  await processor.process({ name: STAFF_INVITE, data });
  await expect(
    processor.process({ name: STAFF_INVITE, data: { ...data, token: 'bad' } }),
  ).rejects.toBeInstanceOf(UnrecoverableError);
  expect(deliverStaffInvite).toHaveBeenCalledExactlyOnceWith(data);
});
