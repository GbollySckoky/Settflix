import type { VerifyPayment } from '../entities/payment.entity.js';

export abstract class PaymentRepository {
  abstract hasSuccessfulPayment(input: VerifyPayment): Promise<boolean>;
}