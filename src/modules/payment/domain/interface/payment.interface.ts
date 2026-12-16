import type { PaymentCurrency } from '../enum/payment-currency.js';
import type { PaymentGateway } from '../enum/payment-gateway.js';
import type { PaymentMethod } from '../enum/payment-method.js';
import type { PaymentStatus } from '../enum/payment-status.js';

export interface PaymentInterface {
  id: string;
  merchantId: string;
  customerId: string;
  reference: string;
  idempotencyKey: string;
  amount: string;
  currency: PaymentCurrency;
  metadata: Record<string, unknown>;
  status: PaymentStatus;
  paymentGateway: PaymentGateway;
  paymentMethod: PaymentMethod;
  paidAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
