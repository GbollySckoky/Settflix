import { expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { PaymentAttemptStatus as Status } from '../../domain/enum/payment-attempt.status.js';
import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';
import { PaymentModule } from '../../payment.module.js';
import { PrismaPaymentAttemptRepository } from './prisma-payment-attempt.repository.js';

const input = {
  paymentId: 'p1',
  attemptNumber: 1,
  paymentGateway: PaymentGateway.PAYSTACK,
  reference: 'ref',
};
const row = {
  ...input,
  id: 'a1',
  updatedAt: new Date(),
  status: Status.PENDING,
  paymentMethod: null,
};

function setup() {
  const Payment = {
    update: vi.fn(),
    where: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    first: vi.fn().mockResolvedValue({ status: 'pending' }),
  };
  const PaymentAttempt = {
    where: vi.fn().mockReturnThis(),
    whereUnique: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
    forUpdate: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([row]),
    aggregate: vi.fn().mockResolvedValue({ total: 11 }),
    create: vi.fn().mockResolvedValue(row),
    update: vi.fn(),
  };
  const orm = {
    public: { AuditLog: { create: vi.fn() }, Payment, PaymentAttempt },
  };
  const prisma = {
    db: { orm, transaction: vi.fn(async (callback) => callback({ orm })) },
  };
  return {
    repo: new PrismaPaymentAttemptRepository(
      prisma as unknown as PrismaService,
    ),
    Payment,
    attempts: PaymentAttempt,
  };
}

it('resolves the attempt repository from PaymentModule', async () => {
  const module = await Test.createTestingModule({ imports: [PaymentModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .compile();
  try {
    expect(module.get(PaymentAttemptRepository)).toBeInstanceOf(
      PrismaPaymentAttemptRepository,
    );
  } finally {
    await module.close();
  }
});

it('locks the merchant payment and creates its first attempt', async () => {
  const { repo, Payment, attempts } = setup();
  const result = await repo.createPaymentAttempt('m1', input);
  expect(Payment.where).toHaveBeenCalledWith({ id: 'p1', merchantId: 'm1' });
  expect(Payment.forUpdate).toHaveBeenCalledBefore(attempts.create);
  expect(attempts.create).toHaveBeenCalledWith({
    ...input,
    paymentMethod: null,
  });
  expect(result).not.toHaveProperty('updatedAt');
});

it.each([
  null,
  { status: 'success' },
  { status: 'cancelled' },
  { status: 'pending', expiresAt: new Date(0) },
])('rejects missing or closed payments %o', async (parent) => {
  const { repo, Payment, attempts } = setup();
  Payment.first.mockResolvedValue(parent);
  await expect(repo.createPaymentAttempt('m1', input)).rejects.toThrow();
  expect(attempts.create).not.toHaveBeenCalled();
});

it('rejects unresolved attempts and stale numbers', async () => {
  const { repo, attempts } = setup();
  attempts.first
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(row);
  await expect(repo.createPaymentAttempt('m1', input)).rejects.toThrow(
    'unresolved',
  );
  await expect(repo.createPaymentAttempt('m1', input)).rejects.toThrow('next');
  expect(attempts.create).not.toHaveBeenCalled();
});

it('scopes references by merchant and rejects ambiguous gateway references', async () => {
  const { repo, attempts } = setup();
  attempts.first.mockResolvedValueOnce(row);
  expect(await repo.findAttemptByReference('m1', 'ref')).toMatchObject(input);
  const eq = vi.fn();
  attempts.where.mock.calls[0][0]({
    payment: { some: (fn: Function) => fn({ merchantId: { eq } }) },
  });
  expect(eq).toHaveBeenCalledWith('m1');
  expect(attempts.where).toHaveBeenCalledWith({ reference: 'ref' });
  attempts.all.mockResolvedValue([row, row]);
  await expect(
    repo.findAttemptByProviderReference('m1', input.paymentGateway, 'provider'),
  ).rejects.toThrow('Ambiguous');
  expect(attempts.where).toHaveBeenCalledWith({
    paymentGateway: 'paystack',
    providerReference: 'provider',
  });
});

it('paginates attempts and exposes the latest attempt and outcome checks', async () => {
  const { repo, attempts } = setup();
  const page = await repo.getPaymentAttempts('m1', 'p1', {
    page: 2,
    limit: 10,
  });
  expect(page.pagination.totalPages).toBe(2);
  expect(attempts.offset).toHaveBeenCalledWith(10);
  expect(attempts.limit).toHaveBeenCalledWith(10);
  expect(page.data[0]).not.toHaveProperty('updatedAt');
  attempts.first
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(row);
  expect(await repo.getLatestPaymentAttempt('m1', 'p1')).toMatchObject(input);
  expect(await repo.hasSuccessfulAttempt('m1', 'p1')).toBe(false);
  expect(await repo.hasPendingAttempt('m1', 'p1')).toBe(true);
});

it('stores gateway details once for a repeated success', async () => {
  const { repo, attempts } = setup();
  const success = { ...row, status: Status.SUCCESS };
  attempts.first
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(success)
    .mockResolvedValueOnce(success);
  const data = {
    id: 'a1',
    status: Status.SUCCESS,
    providerReference: 'external',
  };
  await repo.updateAttemptStatus('m1', data);
  await repo.updateAttemptStatus('m1', data);
  expect(attempts.update).toHaveBeenCalledExactlyOnceWith({
    status: 'success',
    providerReference: 'external',
    completedAt: expect.any(Date),
  });
});

it('refuses an update for another merchant', async () => {
  const { repo, attempts, Payment } = setup();
  attempts.first.mockResolvedValue(row);
  Payment.first.mockResolvedValue(null);
  await expect(
    repo.updateAttemptStatus('m2', { id: row.id, status: Status.FAILED }),
  ).rejects.toThrow('not found');
  expect(Payment.where).toHaveBeenCalledWith({ id: 'p1', merchantId: 'm2' });
  expect(attempts.update).not.toHaveBeenCalled();
});

it('prevents a second successful attempt', async () => {
  const { repo, attempts } = setup();
  attempts.first.mockResolvedValue(row);
  await expect(
    repo.updateAttemptStatus('m1', { id: row.id, status: Status.SUCCESS }),
  ).rejects.toThrow('already');
  expect(attempts.update).not.toHaveBeenCalled();
});

it('persists payment and attempt success together and prevents stale writes', async () => {
  const { repo, Payment, attempts } = setup();
  attempts.first.mockResolvedValue(row);
  const input = {
    paymentId: 'p1',
    attemptId: 'a1',
    providerReference: 'remote',
    status: 'success',
  } as const;
  await repo.recordGatewayResult('m1', input);
  expect(Payment.update).toHaveBeenCalledWith({
    status: 'success',
    paidAt: expect.any(Date),
  });
  expect(attempts.update).toHaveBeenCalledWith(
    expect.objectContaining({
      status: 'success',
      checkoutUrl: null,
      providerReference: 'remote',
    }),
  );
  Payment.first.mockResolvedValue({ status: 'success' });
  attempts.first.mockResolvedValue({ ...row, status: 'success' });
  await repo.recordGatewayResult('m1', input);
  await expect(
    repo.recordGatewayResult('m1', { ...input, status: 'failed' }),
  ).rejects.toThrow();
  expect(Payment.update).toHaveBeenCalledTimes(1);
});

it('resolves a webhook merchant only through its gateway and attempt reference', async () => {
  const { repo, attempts, Payment } = setup();
  const select = vi.fn().mockReturnValue(Payment);
  Object.assign(Payment, { select });
  attempts.first
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ paymentId: 'p1' });
  Payment.first.mockResolvedValue({ merchantId: 'm1' });
  expect(
    await repo.findWebhookTarget(PaymentGateway.MONNIFY, 'ref'),
  ).toBeNull();
  expect(Payment.where).not.toHaveBeenCalled();
  expect(await repo.findWebhookTarget(PaymentGateway.PAYSTACK, 'ref')).toEqual({
    merchantId: 'm1',
    paymentId: 'p1',
  });
  expect(attempts.where).toHaveBeenCalledWith({
    paymentGateway: 'paystack',
    reference: 'ref',
  });
  expect(Payment.where).toHaveBeenCalledWith({
    paymentGateway: 'paystack',
    id: 'p1',
  });
});
