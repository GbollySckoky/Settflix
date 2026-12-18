import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentAccess } from '../payment-access.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';
@Injectable()
export class GetPaymentUseCase {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly access: PaymentAccess,
  ) {}
  async byId(userId: string, merchantId: string, id: string) {
    await this.access.check(userId, merchantId);
    const payment = await this.payments.getTransactionDetails(merchantId, id);
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }
}
