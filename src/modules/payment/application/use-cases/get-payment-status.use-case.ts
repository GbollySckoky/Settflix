import { Injectable, NotFoundException } from '@nestjs/common';
import { minor } from '../../../gateway/domain/amount.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';
import { CheckoutSessionService } from './create-checkout-session.use-case.js';

@Injectable()
export class GetPaymentStatusUseCase {
  constructor(
    private readonly sessions: CheckoutSessionService,
    private readonly payments: PaymentRepository,
  ) {}
  async execute(merchantId: string, checkoutToken: string) {
    const order = await this.sessions.read(merchantId, checkoutToken);
    const payment = await this.payments.findByIdempotencyKey(
      merchantId,
      order.idempotencyKey,
    );
    if (
      !payment ||
      payment.reference !== order.reference ||
      payment.currency !== order.currency ||
      minor(payment.amount) !== minor(order.amount)
    )
      throw new NotFoundException('Payment not found');
    return {
      reference: payment.reference,
      status: payment.status,
      paidAt: payment.paidAt,
    };
  }
}
