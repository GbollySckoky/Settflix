import type { Page } from '../../../../common/pagination.js';
import type {
  GetTransaction,
  PaymentFilters,
  InitializePayment,
  UpdatePaymentStatus,
  VerifyPayment,
} from '../entities/payment.entity.js';
import type { PaymentInterface } from '../interface/payment.interface.js';

export abstract class PaymentRepository {
  abstract initialize(data: InitializePayment): Promise<PaymentInterface>;
  abstract findByReference(
    merchantId: string,
    reference: string,
  ): Promise<PaymentInterface | null>;
  abstract findByIdempotencyKey(
    merchantId: string,
    idempotencyKey: string,
  ): Promise<PaymentInterface | null>;
  abstract hasSuccessfulPayment(input: VerifyPayment): Promise<boolean>;
  abstract getTransactions(
    merchantId: string,
    filters?: PaymentFilters,
  ): Promise<Page<GetTransaction>>;
  abstract getTransactionDetails(
    merchantId: string,
    id: string,
  ): Promise<GetTransaction | null>;
  abstract updatePaymentStatus(data: UpdatePaymentStatus): Promise<void>;
}
