import type { PaymentGateway } from '../../../payment/domain/enum/payment-gateway.js';
export interface MerchantProvider {
  id: string;
  merchantId: string;
  provider: `${PaymentGateway}`;
  isActive: boolean;
  isVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}
