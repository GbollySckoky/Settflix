import type { PaymentCurrency } from '../enum/payment-currency.js';
import type { PaymentGateway } from '../enum/payment-gateway.js';
import type { PaymentMethod } from '../enum/payment-method.js';
import type { PaymentStatus } from '../enum/payment-status.js';

type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | PaymentMetadata;
export interface PaymentMetadata {
  [key: string]: JsonValue;
}

export interface PaymentInterface {
  id: string;
  merchantId: string;
  customerId: string;
  reference: string;
  idempotencyKey: string;
  amount: string;
  currency: PaymentCurrency;
  metadata: PaymentMetadata;
  status: PaymentStatus;
  paymentGateway: PaymentGateway;
  paymentMethod: PaymentMethod;
  paidAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
