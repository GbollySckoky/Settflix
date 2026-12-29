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
import type { Pagination } from '../../../common/pagination.js';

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

  async runBatch(userId: string, merchantId: string, paymentIds: string[]) {
    await this.access.check(userId, merchantId);
    const unique = [...new Set(paymentIds)];
    const payments = await Promise.all(
      unique.map((paymentId) =>
        this.payments.getTransactionDetails(merchantId, paymentId),
      ),
    );
    if (payments.some((payment) => !payment))
      throw new NotFoundException('One or more payments were not found');
    const run = await this.checks.createRun(merchantId, userId, unique.length);
    let matched = 0;
    let issues = 0;
    for (let offset = 0; offset < unique.length; offset += 5) {
      await Promise.all(
        unique.slice(offset, offset + 5).map(async (paymentId) => {
          try {
            const item = await this.run(userId, merchantId, paymentId);
            if (item.outcome === 'matched') matched++;
            else issues++;
            await this.checks.addRunItem({
              merchantId,
              runId: run.id,
              paymentId,
              reconciliationId: item.id,
              outcome: item.outcome,
              reason: item.reason,
            });
          } catch {
            issues++;
            await this.checks.addRunItem({
              merchantId,
              runId: run.id,
              paymentId,
              reconciliationId: null,
              outcome: 'unavailable',
              reason: 'Could not complete this payment check',
            });
          }
        }),
      );
    }
    await this.checks.finishRun(merchantId, run.id, matched, issues);
    return this.checks.runDetails(merchantId, run.id);
  }

  async listRuns(userId: string, merchantId: string, filters: Pagination) {
    await this.access.check(userId, merchantId);
    return this.checks.listRuns(merchantId, filters);
  }

  async runDetails(userId: string, merchantId: string, runId: string) {
    await this.access.check(userId, merchantId);
    return this.checks.runDetails(merchantId, runId);
  }
}
