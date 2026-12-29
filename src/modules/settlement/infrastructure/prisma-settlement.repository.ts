import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../common/pagination.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { isUniqueViolation } from '../../../infrastructure/database/unique-violation.js';
import {
  SettlementRepository,
  cents,
  totals,
  type BatchInput,
  type Item,
} from '../domain/settlement.js';

@Injectable()
export class PrismaSettlementRepository extends SettlementRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async create(merchantId: string, userId: string, input: BatchInput) {
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const {
          Payment,
          PaymentAttempt,
          Reconciliation,
          Settlement,
          SettlementItem,
        } = tx.orm.public;
        const items: Item[] = [];
        // Lock payments in a consistent order for overlapping batches.
        const payments = await Payment.where({ merchantId })
          .where((p) => p.id.in(input.paymentIds))
          .orderBy((p) => p.id.asc())
          .forUpdate()
          .all();
        const first = payments[0];
        if (!first || payments.length !== input.paymentIds.length)
          throw new NotFoundException('Payment not found');
        const refund = await tx.orm.public.Refund.where({ merchantId })
          .where((r) => r.paymentId.in(input.paymentIds))
          .where((r) =>
            r.status.in(['submitting', 'pending', 'processed', 'unknown']),
          )
          .first();
        if (refund)
          throw new ConflictException(
            'Refunded payments require a settlement adjustment',
          );
        for (const payment of payments) {
          if (
            payment.status !== 'success' ||
            !payment.paidAt ||
            payment.currency !== first.currency ||
            payment.paymentGateway !== first.paymentGateway
          )
            throw new ConflictException(
              'Select successful payments in one currency from one gateway',
            );
          const paymentId = payment.id;
          const latest = await Reconciliation.where({ merchantId, paymentId })
            .orderBy([(c) => c.createdAt.desc(), (c) => c.id.desc()])
            .first();
          const attempt = await PaymentAttempt.where({ paymentId })
            .orderBy((a) => a.attemptNumber.desc())
            .first();
          if (
            !latest ||
            latest.outcome !== 'matched' ||
            latest.paymentStatus !== 'success' ||
            latest.gatewayStatus !== 'success' ||
            latest.gateway !== payment.paymentGateway ||
            latest.expectedAmount !== payment.amount ||
            latest.expectedCurrency !== payment.currency ||
            attempt?.status !== 'success' ||
            latest.attemptReference !== attempt.reference
          )
            throw new ConflictException(
              'Each payment needs a matching successful reconciliation for its latest attempt',
            );
          items.push({
            paymentId,
            reconciliationId: latest.id,
            amount: payment.amount,
          });
        }
        const batch = await Settlement.create({
          merchantId,
          createdById: userId,
          reference: input.reference.trim(),
          gateway: first.paymentGateway,
          currency: first.currency,
          ...totals(items, input.feeAmount),
        });
        for (const item of items)
          await SettlementItem.create({
            ...item,
            merchantId,
            settlementId: batch.id,
          });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'settlement.created',
          resourceId: batch.id,
          current: 'pending',
        });
        return batch;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Duplicate settlement reference or payment already included in a settlement',
        );
      throw error;
    }
  }
  async report(merchantId: string, userId: string, id: string, amount: string) {
    return this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.Settlement.where({ merchantId, id });
      const batch = await query.forUpdate().first();
      if (!batch) throw new NotFoundException('Settlement not found');
      if (batch.status !== 'pending') {
        if (
          batch.receivedAmount !== null &&
          cents(batch.receivedAmount) === cents(amount)
        )
          return { batch, changed: false };
        throw new ConflictException('Receipt already recorded');
      }
      const updated = await query.update({
        receivedAmount: amount,
        reportedById: userId,
        reportedAt: new Date(),
        status:
          cents(amount) === cents(batch.netAmount)
            ? 'reported_received'
            : 'discrepancy',
      });
      if (!updated) throw new NotFoundException('Settlement not found');
      if (updated.status === 'reported_received') {
        const { LedgerAccount, JournalEntry, LedgerEntry } = tx.orm.public;
        const clearingCode = `gateway-clearing-${updated.gateway}`;
        let clearing = await LedgerAccount.where({
          merchantId,
          code: clearingCode,
          currency: updated.currency,
        }).first();
        if (!clearing)
          clearing = await LedgerAccount.create({
            merchantId,
            name: `${updated.gateway} clearing`,
            code: clearingCode,
            type: 'ASSET',
            currency: updated.currency,
          });
        let payable = await LedgerAccount.where({
          merchantId,
          code: 'merchant-payable',
          currency: updated.currency,
        }).first();
        if (!payable)
          payable = await LedgerAccount.create({
            merchantId,
            name: 'Merchant payable',
            code: 'merchant-payable',
            type: 'LIABILITY',
            currency: updated.currency,
          });
        let fees = null;
        if (cents(updated.feeAmount) > 0n) {
          fees = await LedgerAccount.where({
            merchantId,
            code: 'processor-fees',
            currency: updated.currency,
          }).first();
          if (!fees)
            fees = await LedgerAccount.create({
              merchantId,
              name: 'Processor fees',
              code: 'processor-fees',
              type: 'EXPENSE',
              currency: updated.currency,
            });
        }
        const journal = await JournalEntry.create({
          merchantId,
          reference: `SET-${updated.id}`,
          idempotencyKey: `settlement-received:${updated.id}`,
          description: `Settlement received ${updated.reference}`,
          type: 'SETTLEMENT',
          currency: updated.currency,
          metadata: { settlementId: updated.id },
        });
        await LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: payable.id,
          amount: updated.netAmount,
          direction: 'DEBIT',
          description: 'Merchant payout settled',
        });
        if (fees)
          await LedgerEntry.create({
            merchantId,
            journalEntryId: journal.id,
            ledgerAccountId: fees.id,
            amount: updated.feeAmount,
            direction: 'DEBIT',
            description: 'Provider processing fees',
          });
        await LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: clearing.id,
          amount: updated.grossAmount,
          direction: 'CREDIT',
          description: 'Provider receivable settled',
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'system',
          action: 'ledger.journal_posted',
          resourceId: journal.id,
          current: 'SETTLEMENT',
        });
      }
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'settlement.receipt',
        resourceId: id,
        previous: batch.status,
        current: updated.status,
      });
      return { batch: updated, changed: true };
    });
  }
  async list(merchantId: string, filters: Pagination) {
    const bounds = pageBounds(filters);
    const query = this.prisma.db.orm.public.Settlement.where({ merchantId });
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
  async details(merchantId: string, id: string) {
    const { Settlement, SettlementItem } = this.prisma.db.orm.public;
    const batch = await Settlement.where({ merchantId, id }).first();
    if (!batch) throw new NotFoundException('Settlement not found');
    const items = await SettlementItem.where({ merchantId, settlementId: id })
      .select('paymentId', 'reconciliationId', 'amount')
      .all();
    return { ...batch, items };
  }
}
