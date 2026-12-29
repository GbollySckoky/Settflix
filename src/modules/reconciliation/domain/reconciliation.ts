import type { Verification } from '../../gateway/domain/payment-gateway.port.js';
import { minor } from '../../gateway/domain/amount.js';
import type { GetTransaction } from '../../payment/domain/entities/payment.entity.js';
import type { GetPaymentAttempt } from '../../payment/domain/entities/payment-attempt.entity.js';
import type { Page, Pagination } from '../../../common/pagination.js';

export type Outcome =
  'matched' | 'mismatch' | 'pending' | 'missing_attempt' | 'unavailable';
export interface Check {
  merchantId: string;
  paymentId: string;
  checkedById: string;
  gateway: string;
  attemptReference: string | null;
  attemptStatus: string | null;
  paymentStatus: string;
  expectedAmount: string;
  expectedCurrency: string;
  gatewayStatus: string | null;
  gatewayAmount: string | null;
  gatewayCurrency: string | null;
  outcome: Outcome;
  reason: string;
}
export type Result = Check & { id: string; createdAt: Date };
export abstract class ReconciliationRepository {
  abstract save(check: Check): Promise<Result>;
  abstract list(
    merchantId: string,
    filters: Pagination & { paymentId?: string; outcome?: Outcome },
  ): Promise<Page<Result>>;
  abstract createRun(
    merchantId: string,
    userId: string,
    totalItems: number,
  ): Promise<{ id: string; merchantId: string }>;
  abstract addRunItem(input: {
    merchantId: string;
    runId: string;
    paymentId: string;
    reconciliationId: string | null;
    outcome: Outcome;
    reason: string;
  }): Promise<void>;
  abstract finishRun(
    merchantId: string,
    runId: string,
    matched: number,
    issues: number,
  ): Promise<void>;
  abstract listRuns(
    merchantId: string,
    filters: Pagination,
  ): Promise<Page<Record<string, unknown>>>;
  abstract runDetails(
    merchantId: string,
    runId: string,
  ): Promise<Record<string, unknown>>;
}

export function compare(
  payment: GetTransaction,
  attempt: GetPaymentAttempt | null,
  verified: Verification | null,
): Pick<Check, 'outcome' | 'reason'> {
  if (!attempt)
    return {
      outcome: 'missing_attempt',
      reason: 'No payment attempt recorded',
    };
  if (attempt.paymentGateway !== payment.paymentGateway)
    return {
      outcome: 'mismatch',
      reason: 'Attempt gateway differs from payment',
    };
  if (!verified)
    return {
      outcome: 'unavailable',
      reason: 'Gateway verification unavailable',
    };
  if (verified.status === 'pending')
    return { outcome: 'pending', reason: 'Gateway has no final result' };
  if (verified.status === 'success') {
    if (verified.reference !== attempt.reference)
      return { outcome: 'mismatch', reason: 'Reference differs' };
    if (verified.currency !== payment.currency)
      return { outcome: 'mismatch', reason: 'Currency differs' };
    if (verified.minorAmount !== minor(payment.amount))
      return { outcome: 'mismatch', reason: 'Amount differs' };
  }
  if (payment.status !== verified.status || attempt.status !== verified.status)
    return {
      outcome: 'mismatch',
      reason: 'Payment, attempt and gateway statuses differ',
    };
  return {
    outcome: 'matched',
    reason: 'Gateway result agrees with local records',
  };
}
