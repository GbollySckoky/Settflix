import type { PaymentInterface } from '../interface/payment.interface.js';

export type InitializePayment = Omit<
  PaymentInterface,
  'id' | 'createdAt' | 'updatedAt' | 'paidAt' | 'expiresAt' | 'status'
>;
export type VerifyPayment = Pick<
  PaymentInterface,
  'reference' | 'customerId' | 'merchantId'
>;
export type GetTransaction = Omit<PaymentInterface, 'idempotencyKey'>;
export type PaymentVerificationDetails = Pick<
  PaymentInterface,
  | 'id'
  | 'amount'
  | 'reference'
  | 'currency'
  | 'customerId'
  | 'merchantId'
  | 'paymentGateway'
  | 'status'
>;
