import { expect, it } from 'vitest';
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
