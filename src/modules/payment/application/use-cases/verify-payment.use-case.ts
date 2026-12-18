import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GatewayResolver } from '../../../gateway/application/gateway-resolver.service.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';
import { CheckoutSessionService } from './create-checkout-session.use-case.js';
import { minor } from '../../../gateway/domain/amount.js';

@Injectable()
export class VerifyPaymentUseCase {
  constructor(
    private readonly sessions: CheckoutSessionService,
    private readonly payments: PaymentRepository,
    private readonly attempts: PaymentAttemptRepository,
    private readonly gateways: GatewayResolver,
  ) {}
  async execute(merchantId: string, checkoutToken: string) {
    const order = this.sessions.read(merchantId, checkoutToken);
    const payment = await this.payments.findByIdempotencyKey(
      merchantId,
      order.idempotencyKey,
    );
    if (
      !payment ||
      payment.reference !== order.reference ||
      order.currency !== payment.currency ||
      minor(order.amount) !== minor(payment.amount)
    )
      throw new NotFoundException('Payment not found');
    const { reference, status, id: paymentId } = payment;
    if (!['pending', 'created', 'processing'].includes(status))
      return { reference, status };
    const attempt = await this.attempts.getLatestPaymentAttempt(
      merchantId,
      paymentId,
    );
    if (!attempt || attempt.paymentGateway !== payment.paymentGateway)
      throw new ConflictException('No matching payment attempt');
    const verification = await this.gateways
      .resolve(attempt.paymentGateway)
      .verify(attempt);
    if (verification.status === 'pending')
      return { reference, status: 'pending' };
    if (
      verification.status === 'success' &&
      (verification.reference !== attempt.reference ||
        verification.currency !== payment.currency ||
        verification.minorAmount !== minor(payment.amount))
    )
      throw new ConflictException(
        'Gateway payment details do not match this order',
      );
    await this.attempts.recordGatewayResult(merchantId, {
      paymentId,
      attemptId: attempt.id,
      status: verification.status,
      providerReference:
        verification.status === 'success'
          ? verification.providerReference
          : (attempt.providerReference ?? attempt.reference),
    });
    return { reference, status: verification.status };
  }
}
