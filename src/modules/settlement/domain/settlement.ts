import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Page, Pagination } from '../../../common/pagination.js';
export interface BatchInput {
  reference: string;
  paymentIds: string[];
  feeAmount: string;
}
export interface Settlement {
  id: string;
  merchantId: string;
  createdById: string;
  reference: string;
  gateway: string;
  currency: string;
  grossAmount: string;
  feeAmount: string;
  netAmount: string;
  status: 'pending' | 'reported_received' | 'discrepancy';
  receivedAmount: string | null;
  reportedAt: Date | null;
  reportedById: string | null;
  createdAt: Date;
}
export type Item = {
  paymentId: string;
  amount: string;
  reconciliationId: string;
};
export abstract class SettlementRepository {
  abstract create(
    merchantId: string,
    userId: string,
    input: BatchInput,
  ): Promise<Settlement>;
  abstract report(
    merchantId: string,
    userId: string,
    id: string,
    amount: string,
  ): Promise<{ batch: Settlement; changed: boolean }>;
  abstract list(
    merchantId: string,
    filters: Pagination,
  ): Promise<Page<Settlement>>;
  abstract details(
    merchantId: string,
    id: string,
  ): Promise<Settlement & { items: Item[] }>;
}

export function cents(amount: string) {
  if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(amount))
    throw new BadRequestException('Invalid settlement amount');
  const [whole, frac = ''] = amount.split('.');
  return BigInt(whole + frac.padEnd(2, '0'));
}
function decimal(n: bigint) {
  return String(n / 100n) + '.' + String(n % 100n).padStart(2, '0');
}
export function totals(items: Item[], feeAmount: string) {
  const gross = items.reduce((sum, item) => sum + cents(item.amount), 0n);
  const fees = cents(feeAmount);
  if (!gross || fees > gross)
    throw new ConflictException(
      'Invalid gross amount or fees exceed gross amount',
    );
  return {
    grossAmount: decimal(gross),
    feeAmount: decimal(fees),
    netAmount: decimal(gross - fees),
  };
}
