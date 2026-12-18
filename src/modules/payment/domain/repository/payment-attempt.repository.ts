import type { Page, Pagination } from '../../../../common/pagination.js';
import type {
  GatewayUpdate,
  CreatePaymentAttempt,
  GetPaymentAttempt,
  UpdatePaymentAttempt,
} from '../entities/payment-attempt.entity.js';
import type { PaymentGateway } from '../enum/payment-gateway.js';

export abstract class PaymentAttemptRepository {
  // Only for authenticated provider notifications. Never accept a merchant ID from a webhook.
  abstract findWebhookTarget(
    gateway: PaymentGateway,
    reference: string,
  ): Promise<{ merchantId: string; paymentId: string } | null>;
  abstract recordGatewayResult(
    merchantId: string,
    result: GatewayUpdate,
  ): Promise<boolean>;
  abstract createPaymentAttempt(
    merchantId: string,
    data: CreatePaymentAttempt,
  ): Promise<GetPaymentAttempt>;
  abstract findAttemptByReference(
    merchantId: string,
    reference: string,
  ): Promise<GetPaymentAttempt | null>;
  abstract findAttemptByProviderReference(
    merchantId: string,
    gateway: PaymentGateway,
    providerReference: string,
  ): Promise<GetPaymentAttempt | null>;
  abstract getPaymentAttempts(
    merchantId: string,
    paymentId: string,
    pagination?: Pagination,
  ): Promise<Page<GetPaymentAttempt>>;
  abstract getLatestPaymentAttempt(
    merchantId: string,
    paymentId: string,
  ): Promise<GetPaymentAttempt | null>;
  abstract updateAttemptStatus(
    merchantId: string,
    data: UpdatePaymentAttempt,
  ): Promise<void>;
  abstract hasSuccessfulAttempt(
    merchantId: string,
    paymentId: string,
  ): Promise<boolean>;
  abstract hasPendingAttempt(
    merchantId: string,
    paymentId: string,
  ): Promise<boolean>;
}
