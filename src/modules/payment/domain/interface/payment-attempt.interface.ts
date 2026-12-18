import type { PaymentAttemptStatus } from '../enum/payment-attempt.status.js';
import type { PaymentGateway } from '../enum/payment-gateway.js';
import type { PaymentMethod } from '../enum/payment-method.js';

export interface PaymentAttempt {
  id: string;
  merchantProviderId?: string | null;
  checkoutUrl?: string | null;
  paymentId: string;
  attemptNumber: number;
  paymentGateway: PaymentGateway;
  paymentMethod: PaymentMethod | null;
  providerReference: string | null;
  reference: string;
  status: PaymentAttemptStatus;
  failureReason: string | null;
  failureCode: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
