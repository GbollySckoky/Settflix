import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../../common/pagination.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { Models } from '../../../../infrastructure/prisma/contract.js';
import type {
  GatewayUpdate,
  CreatePaymentAttempt,
  GetPaymentAttempt,
  UpdatePaymentAttempt,
} from '../../domain/entities/payment-attempt.entity.js';
import { PaymentAttemptStatus as Status } from '../../domain/enum/payment-attempt.status.js';
import type { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import type { PaymentMethod } from '../../domain/enum/payment-method.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';

type Row = Omit<Models.public_PaymentAttempt, 'payment' | 'merchantProvider'>;

// An unknown gateway outcome must be resolved before another charge.
const unresolved = [
  Status.INITIATED,
  Status.PENDING,
  Status.ONGOING,
  Status.PROCESSING,
  Status.QUEUED,
  Status.UNKNOWN,
];

function details(row: Row): GetPaymentAttempt {
  const { updatedAt: _, ...data } = row;
  return {
    ...data,
    status: row.status as Status,
    paymentGateway: row.paymentGateway as PaymentGateway,
    paymentMethod: row.paymentMethod as PaymentMethod | null,
  };
}

@Injectable()
export class PrismaPaymentAttemptRepository extends PaymentAttemptRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private forMerchant(merchantId: string) {
    return this.prisma.db.orm.public.PaymentAttempt.where((a) =>
      a.payment.some((p) => p.merchantId.eq(merchantId)),
    );
  }

  async createPaymentAttempt(merchantId: string, data: CreatePaymentAttempt) {
    const {
      paymentId,
      attemptNumber,
      paymentGateway,
      reference,
      paymentMethod,
    } = data;
    if (!Number.isSafeInteger(attemptNumber) || attemptNumber < 1)
      throw new BadRequestException('Invalid attempt number');
    return this.prisma.db.transaction(async (tx) => {
      const { Payment, PaymentAttempt } = tx.orm.public;
      const payment = await Payment.where({ id: paymentId, merchantId })
        .forUpdate()
        .first();
      if (!payment) throw new NotFoundException('Payment not found');
      if (
        ['success', 'cancelled', 'expired', 'reversed'].includes(
          payment.status,
        ) ||
        (payment.expiresAt && payment.expiresAt.getTime() <= Date.now())
      )
        throw new ConflictException('Payment is closed');
      if (data.merchantProviderId) {
        const provider = await tx.orm.public.MerchantProvider.where({
          id: data.merchantProviderId,
          merchantId,
          provider: paymentGateway,
          isActive: true,
          isVerified: true,
        }).first();
        if (
          !provider ||
          (payment.status !== 'failed' &&
            payment.paymentGateway !== paymentGateway)
        )
          throw new ConflictException('Provider unavailable for payment');
      }
      const attempts = PaymentAttempt.where({ paymentId });
      const blocking = await attempts
        .where((a) =>
          a.status.in([...unresolved, Status.SUCCESS, Status.REVERSED]),
        )
        .select('id')
        .first();
      if (blocking)
        throw new ConflictException(
          'Payment already has an unresolved or settled attempt',
        );
      const latest = await attempts
        .orderBy((a) => a.attemptNumber.desc())
        .select('attemptNumber', 'status')
        .first();
      if (attemptNumber !== (latest?.attemptNumber ?? 0) + 1)
        throw new ConflictException('Expected the next payment attempt number');
      if (payment.status === 'failed') {
        if (
          !latest ||
          latest.status !== 'failed' ||
          !data.merchantProviderId ||
          (await PaymentAttempt.where({ paymentId, paymentGateway }).first())
        )
          throw new ConflictException(
            'Retry requires an unused gateway and confirmed failure',
          );
        await Payment.where({ id: paymentId, merchantId }).update({
          paymentGateway,
          status: 'pending',
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'guest',
          action: 'payment.status',
          resourceId: paymentId,
          previous: payment.status,
          current: 'pending',
        });
      }
      const created = await PaymentAttempt.create({
        paymentId,
        attemptNumber,
        paymentGateway,
        reference,
        paymentMethod: paymentMethod ?? null,
        ...(data.merchantProviderId && {
          merchantProviderId: data.merchantProviderId,
        }),
      });
      await appendAudit(tx, {
        merchantId,
        actorType: 'guest',
        action: 'payment.attempt_created',
        resourceId: paymentId,
        current: paymentGateway,
      });
      return details(created);
    });
  }

  async findWebhookTarget(gateway: PaymentGateway, reference: string) {
    const { PaymentAttempt, Payment } = this.prisma.db.orm.public;
    const attempt = await PaymentAttempt.where({
      paymentGateway: gateway,
      reference,
    })
      .select('paymentId')
      .first();
    if (!attempt) return null;
    const payment = await Payment.where({
      id: attempt.paymentId,
      paymentGateway: gateway,
    })
      .select('merchantId')
      .first();
    return payment
      ? { merchantId: payment.merchantId, paymentId: attempt.paymentId }
      : null;
  }

  async findAttemptByReference(merchantId: string, reference: string) {
    const row = await this.forMerchant(merchantId).where({ reference }).first();
    return row ? details(row) : null;
  }

  async findAttemptByProviderReference(
    merchantId: string,
    gateway: PaymentGateway,
    providerReference: string,
  ) {
    const rows = await this.forMerchant(merchantId)
      .where({ paymentGateway: gateway, providerReference })
      .limit(2)
      .all();
    if (rows.length > 1)
      throw new ConflictException('Ambiguous provider reference');
    return rows.length ? details(rows[0]) : null;
  }

  async getPaymentAttempts(
    merchantId: string,
    paymentId: string,
    pagination?: Pagination,
  ) {
    const bounds = pageBounds(pagination);
    const query = this.forMerchant(merchantId).where({ paymentId });
    const [{ total }, rows] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy((a) => a.attemptNumber.desc())
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(rows.map(details), total, bounds);
  }

  async getLatestPaymentAttempt(merchantId: string, paymentId: string) {
    const row = await this.forMerchant(merchantId)
      .where({ paymentId })
      .orderBy((a) => a.attemptNumber.desc())
      .first();
    return row ? details(row) : null;
  }

  async hasSuccessfulAttempt(merchantId: string, paymentId: string) {
    return !!(await this.forMerchant(merchantId)
      .where({ paymentId, status: Status.SUCCESS })
      .select('id')
      .first());
  }

  async hasPendingAttempt(merchantId: string, paymentId: string) {
    return !!(await this.forMerchant(merchantId)
      .where({ paymentId })
      .where((a) => a.status.in(unresolved))
      .select('id')
      .first());
  }

  async updateAttemptStatus(merchantId: string, data: UpdatePaymentAttempt) {
    const {
      id,
      status,
      providerReference,
      paymentMethod,
      failureReason,
      failureCode,
      completedAt,
    } = data;
    await this.prisma.db.transaction(async (tx) => {
      const { Payment, PaymentAttempt } = tx.orm.public;
      const target = await PaymentAttempt.whereUnique({ id })
        .select('paymentId')
        .first();
      if (!target) throw new NotFoundException('Payment attempt not found');
      const paymentId = target.paymentId;
      const payment = await Payment.where({ id: paymentId, merchantId })
        .forUpdate()
        .first();
      if (!payment) throw new NotFoundException('Payment attempt not found');
      const query = PaymentAttempt.where({ paymentId, id });
      const current = await query.forUpdate().first();
      if (!current) throw new NotFoundException('Payment attempt not found');
      if (current.status === status && !unresolved.includes(status)) return;
      if (
        current.status === Status.REVERSED ||
        (current.status === Status.SUCCESS && status !== Status.REVERSED) ||
        (status === Status.REVERSED && current.status !== Status.SUCCESS)
      )
        throw new ConflictException('Invalid attempt status transition');
      if (
        !unresolved.includes(current.status as Status) &&
        unresolved.includes(status)
      )
        throw new ConflictException(
          'Create a new attempt to retry a completed attempt',
        );
      if (
        status === Status.SUCCESS &&
        (await PaymentAttempt.where({ paymentId })
          .where((a) => a.status.in([Status.SUCCESS, Status.REVERSED]))
          .select('id')
          .first())
      )
        throw new ConflictException('Payment already has a successful attempt');
      await query.update({
        status,
        ...(providerReference !== undefined && { providerReference }),
        ...(paymentMethod !== undefined && { paymentMethod }),
        ...(failureReason !== undefined && { failureReason }),
        ...(failureCode !== undefined && { failureCode }),
        completedAt: unresolved.includes(status)
          ? null
          : (completedAt ?? new Date()),
      });
    });
  }

  // Lock in the same order as attempt creation. Never hold locks during gateway HTTP calls.
  async recordGatewayResult(merchantId: string, result: GatewayUpdate) {
    return this.prisma.db.transaction(async (tx) => {
      const { Payment, PaymentAttempt } = tx.orm.public;
      const payment = Payment.where({ merchantId, id: result.paymentId });
      const current = await payment.forUpdate().first();
      if (!current) throw new NotFoundException('Payment not found');
      const attempt = PaymentAttempt.where({
        paymentId: result.paymentId,
        id: result.attemptId,
      });
      const row = await attempt.forUpdate().first();
      if (!row) throw new NotFoundException('Attempt not found');
      if (
        current.status === result.status &&
        row.status === result.status &&
        result.status !== 'pending'
      )
        return false;
      if (
        !['created', 'pending', 'processing'].includes(current.status) ||
        !unresolved.includes(row.status as Status)
      )
        throw new ConflictException('Payment already resolved');
      const latest = await PaymentAttempt.where({ paymentId: result.paymentId })
        .orderBy((a) => a.attemptNumber.desc())
        .first();
      if (latest?.id !== row.id)
        throw new ConflictException('Stale payment attempt');
      const now = new Date();
      await attempt.update({
        status: result.status,
        providerReference: result.providerReference,
        checkoutUrl: result.status === 'pending' ? result.checkoutUrl : null,
        completedAt: result.status === 'pending' ? null : now,
      });
      await payment.update({
        status: result.status,
        ...(result.status === 'success' && { paidAt: now }),
      });
      if (result.status === 'success')
        await tx.orm.public.CheckoutSession.where({
          merchantId,
          idempotencyKey: current.idempotencyKey,
          status: 'active',
        }).update({ status: 'completed' });
      if (current.status !== result.status)
        await appendAudit(tx, {
          merchantId,
          actorType: 'gateway',
          action: 'payment.status',
          resourceId: result.paymentId,
          previous: current.status,
          current: result.status,
        });
      if (result.status === 'success') {
        const { LedgerAccount, JournalEntry, LedgerEntry } = tx.orm.public;
        const gatewayCode = `gateway-clearing-${current.paymentGateway}`;
        let clearing = await LedgerAccount.where({
          merchantId,
          code: gatewayCode,
          currency: current.currency,
        }).first();
        if (!clearing)
          clearing = await LedgerAccount.create({
            merchantId,
            merchantProviderId: row.merchantProviderId,
            name: `${current.paymentGateway} clearing`,
            code: gatewayCode,
            type: 'ASSET',
            currency: current.currency,
          });
        let payable = await LedgerAccount.where({
          merchantId,
          code: 'merchant-payable',
          currency: current.currency,
        }).first();
        if (!payable)
          payable = await LedgerAccount.create({
            merchantId,
            name: 'Merchant payable',
            code: 'merchant-payable',
            type: 'LIABILITY',
            currency: current.currency,
          });
        const journal = await JournalEntry.create({
          merchantId,
          paymentId: result.paymentId,
          reference: `PAY-${result.paymentId}`,
          idempotencyKey: `payment-success:${result.paymentId}`,
          description: `Successful payment ${current.reference}`,
          type: 'PAYMENT',
          currency: current.currency,
          metadata: {
            gateway: current.paymentGateway,
            attemptReference: row.reference,
          },
        });
        await LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: clearing.id,
          amount: current.amount,
          direction: 'DEBIT',
          description: 'Provider receivable',
        });
        await LedgerEntry.create({
          merchantId,
          journalEntryId: journal.id,
          ledgerAccountId: payable.id,
          amount: current.amount,
          direction: 'CREDIT',
          description: 'Merchant funds payable',
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'gateway',
          action: 'ledger.journal_posted',
          resourceId: journal.id,
          current: 'PAYMENT',
        });
        const endpoints = await tx.orm.public.MerchantWebhookEndpoint.where({
          merchantId,
          isActive: true,
        }).all();
        const eventType = 'payment.succeeded';
        const event = await tx.orm.public.WebhookEvent.create({
          merchantId,
          direction: 'OUTGOING',
          eventType,
          gateway: current.paymentGateway,
          reference: current.reference,
          dedupeKey: `payment:${result.paymentId}:${row.id}:success`,
          status: 'PROCESSED',
          processedAt: now,
          payload: {
            id: `payment:${result.paymentId}:${row.id}:success`,
            type: eventType,
            createdAt: now.toISOString(),
            data: {
              paymentId: result.paymentId,
              reference: current.reference,
              amount: String(current.amount),
              currency: current.currency,
              status: 'success',
            },
          },
        });
        for (const endpoint of endpoints) {
          const subscriptions = Array.isArray(endpoint.events)
            ? endpoint.events
            : [];
          if (subscriptions.includes('*') || subscriptions.includes(eventType))
            await tx.orm.public.WebhookDelivery.create({
              merchantId,
              webhookEventId: event.id,
              endpointId: endpoint.id,
            });
        }
      }
      if (result.status === 'failed') {
        const endpoints = await tx.orm.public.MerchantWebhookEndpoint.where({
          merchantId,
          isActive: true,
        }).all();
        const eventType = 'payment.failed';
        const event = await tx.orm.public.WebhookEvent.create({
          merchantId,
          direction: 'OUTGOING',
          eventType,
          gateway: current.paymentGateway,
          reference: current.reference,
          dedupeKey: `payment:${result.paymentId}:${row.id}:failed`,
          status: 'PROCESSED',
          processedAt: now,
          payload: {
            id: `payment:${result.paymentId}:${row.id}:failed`,
            type: eventType,
            createdAt: now.toISOString(),
            data: {
              paymentId: result.paymentId,
              reference: current.reference,
              amount: String(current.amount),
              currency: current.currency,
              status: 'failed',
            },
          },
        });
        for (const endpoint of endpoints) {
          const subscriptions = Array.isArray(endpoint.events)
            ? endpoint.events
            : [];
          if (subscriptions.includes('*') || subscriptions.includes(eventType))
            await tx.orm.public.WebhookDelivery.create({
              merchantId,
              webhookEventId: event.id,
              endpointId: endpoint.id,
            });
        }
      }
      return true;
    });
  }
}
