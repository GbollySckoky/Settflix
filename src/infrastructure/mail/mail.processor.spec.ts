import { TransactionMail } from './transaction-mail.js';
import { Test } from '@nestjs/testing';
import { UnrecoverableError } from 'bullmq';
import { expect, it, vi } from 'vitest';
import { MailProcessor } from './mail.processor.js';
import { SEND_VERIFICATION_EMAIL_JOB } from './mail.queue.js';
import { MailService } from './mail.service.js';

const job = {
  name: SEND_VERIFICATION_EMAIL_JOB,
  data: { email: 'test@example.com', verificationCode: '012345' },
};

async function setup() {
  const deliverVerificationEmail = vi.fn();
  const module = await Test.createTestingModule({
    providers: [
      MailProcessor,
      { provide: TransactionMail, useValue: {} },
      { provide: MailService, useValue: { deliverVerificationEmail } },
    ],
  }).compile();
  return { processor: module.get(MailProcessor), deliverVerificationEmail };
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
