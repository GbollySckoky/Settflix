import {
  Injectable,
  NotFoundException,
  BadGatewayException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GatewayResolver } from '../../gateway/application/gateway-resolver.service.js';
import type { Verification } from '../../gateway/domain/payment-gateway.port.js';
import { PaymentAccess } from '../../payment/application/payment-access.js';
import { PaymentRepository } from '../../payment/domain/repository/payment.repository.js';
import { PaymentAttemptRepository } from '../../payment/domain/repository/payment-attempt.repository.js';
import { compare, ReconciliationRepository } from '../domain/reconciliation.js';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly access: PaymentAccess,
    private readonly payments: PaymentRepository,
    private readonly attempts: PaymentAttemptRepository,
    private readonly gateways: GatewayResolver,
    private readonly checks: ReconciliationRepository,
  ) {}
  async run(userId: string, merchantId: string, paymentId: string) {
    await this.access.check(userId, merchantId);
    const payment = await this.payments.getTransactionDetails(
      merchantId,
      paymentId,
    );
    if (!payment) throw new NotFoundException('Payment not found');
    const attempt = await this.attempts.getLatestPaymentAttempt(
      merchantId,
      paymentId,
    );
    let verified: Verification | null = null;
    if (attempt && attempt.paymentGateway === payment.paymentGateway) {
      try {
        verified = await this.gateways
          .resolve(attempt.paymentGateway)
          .verify(attempt);
      } catch (error) {
        if (!(
          error instanceof BadGatewayException ||
          error instanceof ServiceUnavailableException
        ))
          throw error;
      }
    }
    const success = verified?.status === 'success' ? verified : null;
    return this.checks.save({
      merchantId,
      paymentId,
      checkedById: userId,
      gateway: payment.paymentGateway,
      attemptReference: attempt?.reference ?? null,
      attemptStatus: attempt?.status ?? null,
      paymentStatus: payment.status,
      expectedAmount: payment.amount,
      expectedCurrency: payment.currency,
      gatewayStatus: verified?.status ?? null,
      gatewayAmount: success ? (success.minorAmount / 100).toFixed(2) : null,
      gatewayCurrency: success?.currency ?? null,
      ...compare(payment, attempt, verified),
    });
  }
  async list(
    userId: string,
    merchantId: string,
    filters: Parameters<ReconciliationRepository['list']>[1],
  ) {
    await this.access.check(userId, merchantId);
    return this.checks.list(merchantId, filters);
  }
}
