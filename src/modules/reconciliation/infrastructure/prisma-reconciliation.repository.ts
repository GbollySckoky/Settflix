import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import { Injectable, ConflictException } from '@nestjs/common';
import { Page, pageBounds } from '../../../common/pagination.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import {
  ReconciliationRepository,
  type Check,
} from '../domain/reconciliation.js';
@Injectable()
export class PrismaReconciliationRepository extends ReconciliationRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async save(check: Check) {
    return this.prisma.db.transaction(async (tx) => {
      const { Payment, PaymentAttempt, Reconciliation } = tx.orm.public;
      const { merchantId, paymentId } = check;
      const payment = await Payment.where({ merchantId, id: paymentId })
        .forUpdate()
        .first();
      const attempt = await PaymentAttempt.where({ paymentId })
        .orderBy((a) => a.attemptNumber.desc())
        .first();
      if (
        !payment ||
        payment.status !== check.paymentStatus ||
        payment.amount !== check.expectedAmount ||
        payment.currency !== check.expectedCurrency ||
        payment.paymentGateway !== check.gateway ||
        (attempt?.reference ?? null) !== check.attemptReference ||
        (attempt?.status ?? null) !== check.attemptStatus
      )
        throw new ConflictException(
          'Payment changed during verification. Run reconciliation again.',
        );
      const saved = await Reconciliation.create({
        ...check,
        gateway: payment.paymentGateway,
        paymentStatus: payment.status,
        expectedCurrency: payment.currency,
        attemptStatus: attempt?.status ?? null,
      });
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: check.checkedById,
        action: 'reconciliation.checked',
        resourceId: saved.id,
        current: saved.outcome,
      });
      return saved;
    });
  }
  async list(
    merchantId: string,
    filters: Parameters<ReconciliationRepository['list']>[1],
  ) {
    const bounds = pageBounds(filters);
    let query = this.prisma.db.orm.public.Reconciliation.where({ merchantId });
    if (filters.paymentId)
      query = query.where({ paymentId: filters.paymentId });
    if (filters.outcome) query = query.where({ outcome: filters.outcome });
    const [{ total }, rows] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
}
