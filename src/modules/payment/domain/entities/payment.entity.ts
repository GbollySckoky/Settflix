import type { PaymentStatus } from '../enum/payment-status.js';
import type { PaymentInterface } from '../interface/payment.interface.js';

export type InitializePayment = Omit<
  PaymentInterface,
  'id' | 'createdAt' | 'updatedAt' | 'paidAt' | 'expiresAt' | 'status'
>;

export type VerifyPayment = Pick<
  PaymentInterface,
  'reference' | 'customerId' | 'merchantId'
>;

export type PaymentVerificationDetails = VerifyPayment &
  Pick<
    PaymentInterface,
    'id' | 'amount' | 'currency' | 'paymentGateway' | 'status'
  >;

export type GetTransaction = Omit<PaymentInterface, 'idempotencyKey'>;

// Only a successful payment sets the payment timestamp.
export type UpdatePaymentStatus = Pick<PaymentInterface, 'merchantId' | 'id'> &
  (
    | { status: PaymentStatus.Success; paidAt: Date }
    | { status: Exclude<PaymentStatus, PaymentStatus.Success>; paidAt?: never }
  );

// The repository takes the authorized merchantId separately.
export type PaymentFilters = Partial<
  Pick<
    PaymentInterface,
    | 'customerId'
    | 'reference'
    | 'status'
    | 'currency'
    | 'paymentGateway'
    | 'paymentMethod'
  >
> & {
  createdFrom?: Date;
  createdTo?: Date;
  page?: number;
  limit?: number;
};
