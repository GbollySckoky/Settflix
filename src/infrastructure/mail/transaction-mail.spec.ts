import { expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { UnrecoverableError, type Queue } from 'bullmq';
import type { PrismaService } from '../database/prisma.service.js';
import { PaymentMailer } from './payment-mailer.js';
import { RefundMailer } from './refund-mailer.js';
import { SettlementMailer } from './settlement-mailer.js';
import { MailProcessor } from './mail.processor.js';
import { MailService } from './mail.service.js';
import { TransactionMail } from './transaction-mail.js';
import {
  PAYMENT_MAIL,
  REFUND_MAIL,
  SETTLEMENT_MAIL,
  type TransactionMailJob,
} from './mail.queue.js';

const merchantId = '550e8400-e29b-41d4-a716-446655440001';
const id = '550e8400-e29b-41d4-a716-446655440002';
const receipt = {
  kind: PAYMENT_MAIL,
  merchantId,
  id,
  status: 'success',
} as const;
function setup(queued = false) {
  const table = (row: unknown) => ({
    where: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn().mockResolvedValue(row),
    all: vi.fn().mockResolvedValue(row),
  });
  const models = {
    PaymentAttempt: table({ paymentId: 'p', paymentGateway: 'paystack' }),
    Payment: table({
      reference: 'ORDER-1',
      amount: '15.00',
      currency: 'NGN',
      customerId: 'c',
    }),
    Merchant: table({ businessName: 'Example Shop' }),
    Customer: table({ email: 'guest@example.com' }),
    Refund: table({ paymentId: 'p', amount: '5.00', currency: 'NGN' }),
    Settlement: table({
      reference: 'batch',
      currency: 'NGN',
      grossAmount: '15.00',
      feeAmount: '1.00',
      netAmount: '14.00',
      receivedAmount: '13.00',
    }),
    MerchantMember: table([{ userId: 'owner' }]),
    User: table([{ email: 'owner@example.com' }]),
  };
  const prisma = {
    db: { orm: { public: models } },
  } as unknown as PrismaService;
  const deliverMessage = vi.fn();
  const mail = { deliverMessage } as unknown as MailService;
  const add = vi.fn();
  const service = new TransactionMail(
    mail,
    new PaymentMailer(prisma),
    new RefundMailer(prisma),
    new SettlementMailer(prisma),
    queued ? ({ add } as unknown as Queue<TransactionMailJob>) : undefined,
  );
  return {
    service,
    models,
    deliverMessage,
    add,
    processor: new MailProcessor(mail, service),
  };
}
it('queues only identifiers and resolves the scoped customer in the worker', async () => {
  const { service, models, deliverMessage, add, processor } = setup(true);
  await service.notify(receipt);
  expect(add).toHaveBeenCalledWith(
    PAYMENT_MAIL,
    receipt,
    expect.objectContaining({ attempts: 5, jobId: expect.any(String) }),
  );
  expect(deliverMessage).not.toHaveBeenCalled();
  await processor.process({ name: PAYMENT_MAIL, data: receipt });
  expect(models.Customer.where).toHaveBeenCalledWith({ merchantId, id: 'c' });
  expect(deliverMessage).toHaveBeenCalledWith(
    expect.objectContaining({
      email: 'guest@example.com',
      text: expect.stringContaining('NGN 15.00'),
    }),
    expect.any(String),
  );
  expect(add).toHaveBeenCalledTimes(1);
});
it('skips stale results and reports failed attempts and processed refunds separately', async () => {
  const { service, models, deliverMessage } = setup();
  models.Payment.first.mockResolvedValueOnce(null);
  await service.notify(receipt);
  expect(deliverMessage).not.toHaveBeenCalled();
  await service.notify({ ...receipt, status: 'failed' });
  await service.notify({
    kind: REFUND_MAIL,
    merchantId,
    id,
    status: 'processed',
  });
  expect(deliverMessage.mock.calls[0][0].subject).toContain('failed');
  expect(deliverMessage.mock.calls[1][0].text).toContain('NGN 5.00');
  expect(deliverMessage.mock.calls[0][1]).not.toBe(
    deliverMessage.mock.calls[1][1],
  );
});
it('sends settlement discrepancies only to verified merchant owners', async () => {
  const { service, models, deliverMessage } = setup();
  await service.notify({
    kind: SETTLEMENT_MAIL,
    merchantId,
    id,
    status: 'discrepancy',
  });
  expect(models.MerchantMember.where).toHaveBeenCalledWith({
    merchantId,
    role: 'OWNER',
  });
  expect(models.User.where).toHaveBeenCalledWith({ emailVerified: true });
  expect(deliverMessage.mock.calls[0][0]).toMatchObject({
    email: 'owner@example.com',
    text: expect.stringContaining('NGN 13.00'),
  });
});
it('isolates post-commit errors but propagates delivery failures to BullMQ', async () => {
  const { service, processor, deliverMessage } = setup();
  const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  try {
    deliverMessage.mockRejectedValue(new Error('offline'));
    await expect(service.notify(receipt)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    await expect(
      processor.process({ name: PAYMENT_MAIL, data: receipt }),
    ).rejects.toThrow('offline');
    await expect(
      processor.process({ name: REFUND_MAIL, data: receipt }),
    ).rejects.toThrow(UnrecoverableError);
  } finally {
    log.mockRestore();
  }
});
