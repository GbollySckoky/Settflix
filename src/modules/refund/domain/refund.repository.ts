import { ConflictException } from '@nestjs/common';
import { minor } from '../../gateway/domain/amount.js';
import type {
  RefundRequest,
  RefundResponse,
} from '../../gateway/domain/payment-gateway.port.js';
import type { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import type { Page, Pagination } from '../../../common/pagination.js';

export interface RefundInput {
  paymentId: string;
  amount: string;
  reason: string;
  idempotencyKey: string;
}
export interface Refund extends RefundRequest, RefundInput {
  merchantId: string;
  requestedById: string;
  gateway: `${PaymentGateway}`;
  providerRefundId: string | null;
  status: RefundResponse['status'] | 'submitting' | 'unknown';
  createdAt: Date;
  updatedAt: Date;
}
export type RefundUpdate =
  RefundResponse | { status: 'unknown'; providerRefundId: null };
export abstract class RefundRepository {
  abstract reserve(
    merchantId: string,
    userId: string,
    input: RefundInput,
    validate: (
      gateway: PaymentGateway,
      total: string,
      currency: string,
    ) => void,
  ): Promise<{ refund: Refund; created: boolean }>;
  abstract get(merchantId: string, id: string): Promise<Refund>;
  abstract list(
    merchantId: string,
    filters: Pagination & { paymentId?: string },
  ): Promise<Page<Refund>>;
  abstract update(
    merchantId: string,
    id: string,
    update: RefundUpdate,
  ): Promise<{ refund: Refund; changed: boolean }>;
}

export function checkBalance(
  total: string,
  requested: string,
  history: Pick<Refund, 'amount' | 'status'>[],
) {
  if (history.some((r) => r.status !== 'failed' && r.status !== 'processed'))
    throw new ConflictException(
      'Resolve the outstanding refund before requesting another',
    );
  const used = history.reduce(
    (sum, r) => (r.status === 'processed' ? sum + minor(r.amount) : sum),
    0,
  );
  if (minor(requested) <= 0 || used + minor(requested) > minor(total))
    throw new ConflictException('Amount exceeds the refundable balance');
}
