import { PaymentAttempt } from '../interface/payment-attempt.interface.js';

export type CreatePaymentAttempt = Pick<
  PaymentAttempt,
  'paymentId' | 'attemptNumber' | 'paymentGateway' | 'reference'
> &
  Partial<Pick<PaymentAttempt, 'paymentMethod' | 'merchantProviderId'>>;

export type UpdatePaymentAttempt = Pick<PaymentAttempt, 'id' | 'status'> &
  Partial<
    Pick<
      PaymentAttempt,
      | 'providerReference'
      | 'paymentMethod'
      | 'failureReason'
      | 'failureCode'
      | 'completedAt'
    >
  >;

export type GetPaymentAttempt = Omit<PaymentAttempt, 'updatedAt'>;
export type GatewayUpdate =
  | {
      paymentId: string;
      attemptId: string;
      providerReference: string;
      status: 'pending';
      checkoutUrl: string;
    }
  | {
      paymentId: string;
      attemptId: string;
      providerReference: string;
      status: 'success' | 'failed';
    };
