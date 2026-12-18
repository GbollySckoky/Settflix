import { PaymentStatus } from '../../domain/enum/payment-status.js';
import { PaymentCurrency } from '../../domain/enum/payment-currency.js';
import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { PaymentMethod } from '../../domain/enum/payment-method.js';
import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { PrismaPaymentRepository } from './prisma-payment.repository.js';

const input = { reference: 'pay-1', customerId: 'c1', merchantId: 'm1' };

function collection(row: Record<string, string>) {
  return {
    where(filter: Record<string, string>) {
      const matches = Object.entries(filter).every(
        ([key, value]) => row[key] === value,
      );
      return {
        select: () => ({
          first: async () => (matches ? { id: row.id } : null),
        }),
      };
    },
  };
}

it.each([
  ['success', 'm1', {}, true],
  ['pending', 'm1', {}, false],
  ['reversed', 'm1', {}, false],
  ['success', 'm2', {}, false],
  ['success', 'm1', { customerId: 'c2' }, false],
  ['success', 'm1', { merchantId: 'm2' }, false],
  ['success', 'm1', { reference: 'other' }, false],
] as const)(
  'checks status %s, customer merchant %s and input %o',
  async (status, merchantId, changes, expected) => {
    const Payment = collection({ id: 'p1', ...input, status });
    const Customer = collection({ id: 'c1', merchantId });
    const prisma = { db: { orm: { public: { Payment, Customer } } } };
    const repository = new PrismaPaymentRepository(
      prisma as unknown as PrismaService,
    );
    expect(
      await repository.hasSuccessfulPayment({ ...input, ...changes }),
    ).toBe(expected);
  },
);

it('scopes transaction pages and excludes the idempotency key from reads', async () => {
  const row = {
    ...input,
    id: 'p1',
    idempotencyKey: 'private',
    PaymentMethod: 'card',
    metadata: {},
  };
  const Payment = {
    where: vi.fn().mockReturnThis(),
    aggregate: vi.fn().mockResolvedValue({ total: 11 }),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([row]),
    first: vi.fn().mockResolvedValueOnce(row).mockResolvedValueOnce(null),
  };
  const repo = new PrismaPaymentRepository({
    db: { orm: { public: { Payment } } },
  } as unknown as PrismaService);
  const result = await repo.getTransactions('m1', { page: 2, limit: 10 });
  expect(Payment.where).toHaveBeenCalledWith({ merchantId: 'm1' });
  expect(Payment.offset).toHaveBeenCalledWith(10);
  expect(Payment.limit).toHaveBeenCalledWith(10);
  expect(result.pagination).toEqual({
    page: 2,
    limit: 10,
    total: 11,
    totalPages: 2,
  });
  expect(result.data[0]).not.toHaveProperty('idempotencyKey');
  expect(result.data[0].paymentMethod).toBe('card');
  expect(await repo.getTransactionDetails('m1', 'p1')).toEqual(result.data[0]);
  expect(await repo.getTransactionDetails('m2', 'p1')).toBeNull();
  expect(Payment.where).toHaveBeenCalledWith({ merchantId: 'm2', id: 'p1' });
});

it('checks customer ownership before creating a payment and maps the Prisma method field', async () => {
  const Customer = {
    where: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'c1' }),
  };
  const Payment = { create: vi.fn(async (data) => ({ ...data, id: 'p1' })) };
  const repo = new PrismaPaymentRepository({
    db: {
      orm: { public: { Customer, Payment } },
      transaction: vi.fn(async (fn) =>
        fn({ orm: { public: { Payment, AuditLog: { create: vi.fn() } } } }),
      ),
    },
  } as unknown as PrismaService);
  const data = {
    ...input,
    amount: '15.00',
    currency: PaymentCurrency.NGN,
    metadata: {},
    paymentGateway: PaymentGateway.PAYSTACK,
    paymentMethod: PaymentMethod.CARD,
    idempotencyKey: 'key',
  };
  await expect(repo.initialize(data)).rejects.toThrow(
    'Customer does not belong',
  );
  expect(Payment.create).not.toHaveBeenCalled();
  expect(Customer.where).toHaveBeenCalledWith({ id: 'c1', merchantId: 'm1' });
  expect(await repo.initialize(data)).toMatchObject(data);
  expect(Payment.create).toHaveBeenCalledWith(
    expect.objectContaining({ PaymentMethod: 'card' }),
  );
});

function setupPayment() {
  const Payment = {
    where: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
    update: vi.fn(),
    aggregate: vi.fn().mockResolvedValue({ total: 0 }),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([]),
  };
  const orm = { public: { AuditLog: { create: vi.fn() }, Payment } };
  const db = { orm, transaction: vi.fn(async (callback) => callback({ orm })) };
  const repo = new PrismaPaymentRepository({ db } as unknown as PrismaService);
  return { Payment, repo };
}

it.each([
  ['findByReference', 'reference'],
  ['findByIdempotencyKey', 'idempotencyKey'],
] as const)('scopes %s by merchant', async (method, field) => {
  const { Payment, repo } = setupPayment();
  Payment.first
    .mockResolvedValueOnce({ ...input, metadata: {}, idempotencyKey: 'key' })
    .mockResolvedValueOnce(null);
  expect(await repo[method]('m1', 'lookup')).toMatchObject({
    merchantId: 'm1',
    idempotencyKey: 'key',
  });
  expect(Payment.where).toHaveBeenCalledWith({
    merchantId: 'm1',
    [field]: 'lookup',
  });
  expect(await repo[method]('m2', 'lookup')).toBeNull();
});

it('applies transaction filters before counting and paging', async () => {
  const { repo, Payment } = setupPayment();
  const createdFrom = new Date(0),
    createdTo = new Date(1000);
  await repo.getTransactions('m1', {
    customerId: 'c1',
    reference: 'pay-1',
    currency: PaymentCurrency.NGN,
    paymentGateway: PaymentGateway.PAYSTACK,
    paymentMethod: PaymentMethod.CARD,
    status: PaymentStatus.Pending,
    createdFrom,
    createdTo,
  });
  expect(
    Payment.where.mock.calls.slice(0, 7).map(([filter]) => filter),
  ).toEqual([
    { merchantId: 'm1' },
    { customerId: 'c1' },
    { reference: 'pay-1' },
    { status: 'pending' },
    { currency: 'NGN' },
    { paymentGateway: 'paystack' },
    { PaymentMethod: 'card' },
  ]);
  const createdAt = { gte: vi.fn(), lte: vi.fn() };
  for (const [predicate] of Payment.where.mock.calls.slice(7))
    predicate({ createdAt });
  expect(createdAt.gte).toHaveBeenCalledWith(createdFrom);
  expect(createdAt.lte).toHaveBeenCalledWith(createdTo);
  expect(Payment.where).toHaveBeenCalledBefore(Payment.aggregate);
  await expect(
    repo.getTransactions('m1', {
      createdFrom: createdTo,
      createdTo: createdFrom,
    }),
  ).rejects.toThrow('createdFrom');
});

const ids = { merchantId: 'm1', id: 'p1' };
it('locks a scoped payment and records success once', async () => {
  const { repo, Payment } = setupPayment();
  Payment.first
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValueOnce({ status: 'success' });
  const paidAt = new Date(1000);
  await repo.updatePaymentStatus({
    ...ids,
    status: PaymentStatus.Success,
    paidAt,
  });
  await repo.updatePaymentStatus({
    ...ids,
    status: PaymentStatus.Success,
    paidAt: new Date(2000),
  });
  expect(Payment.where).toHaveBeenCalledWith(ids);
  expect(Payment.forUpdate).toHaveBeenCalledBefore(Payment.update);
  expect(Payment.update).toHaveBeenCalledExactlyOnceWith({
    status: 'success',
    paidAt,
  });
});

it.each([null, { status: 'success' }, { status: 'reversed' }])(
  'rejects a pending update for %o',
  async (current) => {
    const { repo, Payment } = setupPayment();
    Payment.first.mockResolvedValue(current);
    await expect(
      repo.updatePaymentStatus({ ...ids, status: PaymentStatus.Pending }),
    ).rejects.toThrow(current ? 'Invalid payment status' : 'Payment not found');
    expect(Payment.update).not.toHaveBeenCalled();
  },
);

it('preserves paidAt on reversal and rejects reversing a pending payment', async () => {
  const { repo, Payment } = setupPayment();
  Payment.first
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValueOnce({ status: 'success' });
  await expect(
    repo.updatePaymentStatus({ ...ids, status: PaymentStatus.Reversed }),
  ).rejects.toThrow('Invalid payment status');
  await repo.updatePaymentStatus({ ...ids, status: PaymentStatus.Reversed });
  expect(Payment.update).toHaveBeenCalledExactlyOnceWith({
    status: 'reversed',
  });
});
