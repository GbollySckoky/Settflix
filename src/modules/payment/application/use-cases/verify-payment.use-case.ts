import { TransactionMail } from '../../../../infrastructure/mail/transaction-mail.js';
import { PAYMENT_MAIL } from '../../../../infrastructure/mail/mail.queue.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { GetTransaction } from '../../domain/entities/payment.entity.js';
import type { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { GatewayResolver } from '../../../gateway/application/gateway-resolver.service.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';
import { CheckoutSessionService } from './create-checkout-session.use-case.js';
import { minor } from '../../../gateway/domain/amount.js';

@Injectable()
export class VerifyPaymentUseCase {
  constructor(
    private readonly notifications: TransactionMail,
    private readonly sessions: CheckoutSessionService,
    private readonly payments: PaymentRepository,
    private readonly attempts: PaymentAttemptRepository,
    private readonly gateways: GatewayResolver,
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
      order.currency !== payment.currency ||
      minor(order.amount) !== minor(payment.amount)
    )
      throw new NotFoundException('Payment not found');
    return this.verifyLatest(payment);
  }

  async fromWebhook(
    gateway: PaymentGateway,
    reference: string,
    providerReference?: string,
  ) {
    const target = await this.attempts.findWebhookTarget(gateway, reference);
    if (!target) return null;
    const payment = await this.payments.getTransactionDetails(
      target.merchantId,
      target.paymentId,
    );
    if (!payment || payment.paymentGateway !== gateway) return null;
    return this.verifyLatest(payment, { reference, providerReference });
  }

  private async verifyLatest(
    payment: GetTransaction,
    event?: { reference: string; providerReference?: string },
  ) {
    const { merchantId, reference, status, id: paymentId } = payment;
    if (!['pending', 'created', 'processing'].includes(status))
      return { reference, status };
    const attempt = await this.attempts.getLatestPaymentAttempt(
      merchantId,
      paymentId,
    );
    if (!attempt || attempt.paymentGateway !== payment.paymentGateway)
      throw new ConflictException('No matching payment attempt');
    if (
      event &&
      (attempt.reference !== event.reference ||
        (event.providerReference &&
          attempt.providerReference &&
          attempt.providerReference !== event.providerReference))
    )
      throw new ConflictException('Webhook does not match the latest attempt');
    // A Monnify callback can arrive before the initialization response is saved.
    const providerReference =
      attempt.providerReference ?? event?.providerReference ?? null;
    const verification = await this.gateways
      .resolve(attempt.paymentGateway)
      .verify({ reference: attempt.reference, providerReference });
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
    const changed = await this.attempts.recordGatewayResult(merchantId, {
      paymentId,
      attemptId: attempt.id,
      status: verification.status,
      providerReference:
        verification.status === 'success'
          ? verification.providerReference
          : (providerReference ?? attempt.reference),
    });
    if (changed)
      await this.notifications.notify({
        kind: PAYMENT_MAIL,
        merchantId,
        id: attempt.id,
        status: verification.status,
      });
    return { reference, status: verification.status };
  }
}
