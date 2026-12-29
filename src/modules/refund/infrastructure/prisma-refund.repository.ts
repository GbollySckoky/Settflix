import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import {
  ConflictException,
  NotFoundException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { isUniqueViolation } from '../../../infrastructure/database/unique-violation.js';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../common/pagination.js';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { minor } from '../../gateway/domain/amount.js';
import {
  RefundRepository,
  checkBalance,
  type RefundInput,
  type RefundUpdate,
} from '../domain/refund.repository.js';

@Injectable()
export class PrismaRefundRepository extends RefundRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async reserve(
    merchantId: string,
    userId: string,
    input: RefundInput,
    validate: Parameters<RefundRepository['reserve']>[3],
  ) {
    const { paymentId, idempotencyKey, amount, reason } = input;
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const { Payment, PaymentAttempt, Refund, SettlementItem } =
          tx.orm.public;
        // Serialize balance checks and settlement creation on the same payment row.
        const payment = await Payment.where({ merchantId, id: paymentId })
          .forUpdate()
          .first();
        if (!payment) throw new NotFoundException('Payment not found');
        const existing = await Refund.where({
          merchantId,
          idempotencyKey,
        }).first();
        if (existing) {
          if (
            existing.paymentId !== paymentId ||
            minor(existing.amount) !== minor(amount) ||
            existing.reason !== reason
          )
            throw new ConflictException(
              'Refund key already used with different details',
            );
          return { created: false, refund: existing };
        }
        if (payment.status !== 'success' || !payment.paidAt)
          throw new ConflictException(
            'Only successful payments can be refunded',
          );
        if (await SettlementItem.where({ merchantId, paymentId }).first())
          throw new ConflictException(
            'Settlement adjustment required before refund',
          );
        const attempt = await PaymentAttempt.where({
          paymentId,
          status: 'success',
          paymentGateway: payment.paymentGateway,
        }).first();
        if (!attempt)
          throw new ConflictException('No successful gateway attempt');
        const history = await Refund.where({ merchantId, paymentId })
          .select('amount', 'status')
          .all();
        checkBalance(payment.amount, amount, history);
        validate(
          payment.paymentGateway as PaymentGateway,
          payment.amount,
          payment.currency,
        );
        const refund = await Refund.create({
          merchantId,
          paymentId,
          requestedById: userId,
          amount,
          reason,
          idempotencyKey,
          gateway: payment.paymentGateway,
          currency: payment.currency,
          attemptReference: attempt.reference,
          transactionReference: attempt.providerReference,
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'refund.requested',
          resourceId: refund.id,
          current: 'submitting',
        });
        return { created: true, refund };
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Refund request already exists');
      throw error;
    }
  }
  async get(merchantId: string, id: string) {
    const refund = await this.prisma.db.orm.public.Refund.where({
      merchantId,
      id,
    }).first();
    if (!refund) throw new NotFoundException('Refund not found');
    return refund;
  }
  async list(merchantId: string, filters: Pagination & { paymentId?: string }) {
    const bounds = pageBounds(filters);
    let query = this.prisma.db.orm.public.Refund.where({ merchantId });
    if (filters.paymentId)
      query = query.where({ paymentId: filters.paymentId });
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
  async update(merchantId: string, id: string, update: RefundUpdate) {
    return this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.Refund.where({ merchantId, id });
      const current = await query.forUpdate().first();
      if (!current) throw new NotFoundException('Refund not found');
      if (['processed', 'failed'].includes(current.status))
        return { refund: current, changed: false };
      if (
        current.providerRefundId &&
        current.providerRefundId !== update.providerRefundId
      )
        throw new ConflictException('Refund identifier mismatch');
      const saved = await query.update({ ...update });
      if (!saved) throw new NotFoundException('Refund not found');
      if (current.status !== saved.status)
        await appendAudit(tx, {
          merchantId,
          actorType: saved.status === 'unknown' ? 'system' : 'gateway',
          action: 'refund.status',
          resourceId: id,
          previous: current.status,
          current: saved.status,
        });
      if (saved.status === 'processed' && current.status !== 'processed') {
        const payment = await tx.orm.public.Payment.where({
          merchantId,
          id: saved.paymentId,
        }).first();
        const attempt = await tx.orm.public.PaymentAttempt.where({
          paymentId: saved.paymentId,
          status: 'success',
        })
          .orderBy((row) => row.attemptNumber.desc())
          .first();
        if (!payment) throw new NotFoundException('Refund payment not found');
        const clearingCode = `gateway-clearing-${saved.gateway}`;
        let clearing = await tx.orm.public.LedgerAccount.where({
          merchantId,
          code: clearingCode,
          currency: saved.currency,
        }).first();
        if (!clearing)
          clearing = await tx.orm.public.LedgerAccount.create({
            merchantId,
            merchantProviderId: attempt?.merchantProviderId,
            name: `${saved.gateway} clearing`,
            code: clearingCode,
            type: 'ASSET',
            currency: saved.currency,
          });
        let payable = await tx.orm.public.LedgerAccount.where({
          merchantId,
          code: 'merchant-payable',
          currency: saved.currency,
        }).first();
        if (!payable)
          payable = await tx.orm.public.LedgerAccount.create({
            merchantId,
            name: 'Merchant payable',
            code: 'merchant-payable',
            type: 'LIABILITY',
            currency: saved.currency,
          });
        const journal = await tx.orm.public.JournalEntry.create({
          merchantId,
          paymentId: saved.paymentId,
          reference: `REF-${saved.id}`,
          idempotencyKey: `refund-processed:${saved.id}`,
          description: `Processed refund ${saved.id}`,
          type: 'REFUND',
          currency: saved.currency,
          metadata: { refundId: saved.id },
        });
        await tx.orm.public.LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: payable.id,
          amount: String(saved.amount),
          direction: 'DEBIT',
          description: 'Refund reduces merchant payable',
        });
        await tx.orm.public.LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: clearing.id,
          amount: String(saved.amount),
          direction: 'CREDIT',
          description: 'Refund reduces provider receivable',
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'system',
          action: 'ledger.journal_posted',
          resourceId: journal.id,
          current: 'REFUND',
        });
      }
      return { refund: saved, changed: current.status !== saved.status };
    });
  }
}
