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
  validate(method: PaymentMethod, currency: PaymentCurrency): void;
  initialize(order: GatewayOrder): Promise<Checkout>;
  verify(attempt: GatewayReference): Promise<Verification>;
}
