import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { PrismaSettlementRepository } from './prisma-settlement.repository.js';
const payment = {
  id: 'p',
  amount: '10.01',
  status: 'success',
  paidAt: new Date(),
  currency: 'NGN',
  paymentGateway: 'paystack',
};
const input = { reference: 'batch', paymentIds: ['p'], feeAmount: '0.02' };
const matched = {
  id: 'r',
  outcome: 'matched',
  paymentStatus: 'success',
  gatewayStatus: 'success',
  gateway: 'paystack',
  expectedAmount: '10.01',
  expectedCurrency: 'NGN',
  attemptReference: 'a',
};
function setup() {
  const table = () => ({
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    all: vi.fn(),
    first: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  });
  const Payment = table(),
    PaymentAttempt = table(),
    Reconciliation = table(),
    Settlement = table(),
    SettlementItem = table();
  Payment.all.mockResolvedValue([payment]);
  PaymentAttempt.first.mockResolvedValue({ reference: 'a', status: 'success' });
  Reconciliation.first.mockResolvedValue(matched);
  Settlement.create.mockResolvedValue({ id: 'batch' });
  Settlement.first.mockResolvedValue({ status: 'pending', netAmount: '9.99' });
  Settlement.update.mockImplementation((x) => x);
  const orm = {
    public: {
      AuditLog: { create: vi.fn() },
      Refund: table(),
      Payment,
      PaymentAttempt,
      Reconciliation,
      Settlement,
      SettlementItem,
    },
  };
  const db = { transaction: vi.fn(async (fn) => fn({ orm })) };
  return {
    repo: new PrismaSettlementRepository({ db } as unknown as PrismaService),
    ...orm.public,
  };
}
it('locks scoped payments, calculates exact totals and links the evidence', async () => {
  const { repo, Payment, Settlement, SettlementItem } = setup();
  await repo.create('m', 'owner', input);
  expect(Payment.where).toHaveBeenCalledWith({ merchantId: 'm' });
  expect(Payment.forUpdate).toHaveBeenCalledBefore(Settlement.create);
  expect(Settlement.create).toHaveBeenCalledWith(
    expect.objectContaining({
      merchantId: 'm',
      createdById: 'owner',
      grossAmount: '10.01',
      netAmount: '9.99',
    }),
  );
  expect(SettlementItem.create).toHaveBeenCalledWith({
    merchantId: 'm',
    paymentId: 'p',
    settlementId: 'batch',
    amount: '10.01',
    reconciliationId: 'r',
  });
});
it.each([
  null,
  { ...matched, outcome: 'mismatch' },
  { ...matched, attemptReference: 'old' },
  { ...matched, expectedAmount: '10.03' },
])('rejects insufficient evidence %j', async (evidence) => {
  const { repo, Reconciliation, Settlement } = setup();
  Reconciliation.first.mockResolvedValue(evidence);
  await expect(repo.create('m', 'owner', input)).rejects.toThrow('matching');
  expect(Settlement.create).not.toHaveBeenCalled();
});
it('rejects missing, mixed, failed and duplicate payments and oversized fees', async () => {
  const { repo, Payment, SettlementItem } = setup();
  const create = () => repo.create('m', 'actor', input);
  Payment.all.mockResolvedValueOnce([]);
  await expect(create()).rejects.toThrow('not found');
  for (const change of [
    { currency: 'USD' },
    { paymentGateway: 'monnify' },
    { status: 'failed' },
  ]) {
    Payment.all.mockResolvedValueOnce([
      payment,
      { ...payment, id: 'q', ...change },
    ]);
    await expect(
      repo.create('m', 'actor', { ...input, paymentIds: ['p', 'q'] }),
    ).rejects.toThrow('successful payments');
  }
  await expect(
    repo.create('m', 'actor', { ...input, feeAmount: '10.02' }),
  ).rejects.toThrow('fees');
  SettlementItem.create.mockRejectedValue({ sqlState: '23505' });
  await expect(create()).rejects.toThrow('already included');
});
it('flags short receipts and prevents overwriting prior reports', async () => {
  const { repo, Settlement } = setup();
  const report = (amount: string) => repo.report('m', 'actor', 'batch', amount);
  expect((await report('9.99')).batch).toMatchObject({
    status: 'reported_received',
  });
  expect((await report('9.90')).batch).toMatchObject({ status: 'discrepancy' });
  Settlement.first.mockResolvedValue({
    status: 'discrepancy',
    receivedAmount: '9.90',
  });
  expect((await report('9.9')).changed).toBe(false);
  await expect(report('9.99')).rejects.toThrow('already recorded');
  expect(Settlement.update).toHaveBeenCalledTimes(2);
});
