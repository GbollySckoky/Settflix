import type { PaymentCurrency } from '../../payment/domain/enum/payment-currency.js';
import type { PaymentMethod } from '../../payment/domain/enum/payment-method.js';

export interface GatewayOrder {
  reference: string;
  amount: string;
  currency: PaymentCurrency;
  paymentMethod: PaymentMethod;
  email: string;
  name: string;
}
export interface GatewayReference {
  reference: string;
  providerReference: string | null;
}
export interface Checkout {
  checkoutUrl: string;
  providerReference: string;
}
export type Verification =
  | { status: 'pending' | 'failed' }
  | {
      status: 'success';
      reference: string;
      currency: string;
      minorAmount: number;
      providerReference: string;
    };
export interface PaymentGatewayPort {
  verifyCredentials(): Promise<void>;
  validateRefund(amount: string, total: string, currency: string): void;
  refund(input: RefundRequest): Promise<RefundResponse>;
  refundStatus(
    input: RefundRequest,
    providerRefundId: string,
  ): Promise<RefundResponse>;
  validate(method: PaymentMethod, currency: PaymentCurrency): void;
  initialize(order: GatewayOrder): Promise<Checkout>;
  verify(attempt: GatewayReference): Promise<Verification>;
}
export interface RefundRequest {
  id: string;
  attemptReference: string;
  transactionReference: string | null;
  currency: string;
  amount: string;
  reason: string;
}
export interface RefundResponse {
  providerRefundId: string;
  status: 'processed' | 'failed' | 'pending';
}
