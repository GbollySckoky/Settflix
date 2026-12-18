import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import { isUniqueViolation } from '../../../../infrastructure/database/unique-violation.js';
import type { PaymentMetadata } from '../../domain/interface/payment.interface.js';
import { Page, pageBounds } from '../../../../common/pagination.js';
import type { Models } from '../../../../infrastructure/prisma/contract.js';
import type {
  InitializePayment,
  PaymentFilters,
  UpdatePaymentStatus,
  VerifyPayment,
  GetTransaction,
} from '../../domain/entities/payment.entity.js';
import { PaymentCurrency } from '../../domain/enum/payment-currency.js';
import { PaymentGateway } from '../../domain/enum/payment-gateway.js';
import { PaymentMethod } from '../../domain/enum/payment-method.js';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';

import { PaymentStatus } from '../../domain/enum/payment-status.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';

type PaymentRow = Omit<
  Models.public_Payment,
  | 'customer'
  | 'merchant'
  | 'paymentAttempts'
  | 'reconciliations'
  | 'settlementItems'
  | 'refunds'
>;

function transaction(row: PaymentRow): GetTransaction {
  const {
    id,
    merchantId,
    customerId,
    reference,
    amount,
    currency,
    metadata,
    status,
    paymentGateway,
    PaymentMethod: method,
    paidAt,
    expiresAt,
    createdAt,
    updatedAt,
  } = row;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata))
    throw new Error('Expected payment metadata to be an object');
  return {
    id,
    merchantId,
    customerId,
    reference,
    amount,
    currency: currency as PaymentCurrency,
    metadata: metadata as PaymentMetadata,
    status: status as PaymentStatus,
    paymentGateway: paymentGateway as PaymentGateway,
    paymentMethod: method as PaymentMethod,
    paidAt,
    expiresAt,
    createdAt,
    updatedAt,
  };
}

function paymentRecord(row: PaymentRow) {
  return { ...transaction(row), idempotencyKey: row.idempotencyKey };
}

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async initialize(input: InitializePayment) {
    const { paymentMethod, ...data } = input;
    const { Customer } = this.prisma.db.orm.public;
    const customer = await Customer.where({
      id: data.customerId,
      merchantId: data.merchantId,
    })
      .select('id')
      .first();
    if (!customer)
      throw new BadRequestException(
        'Customer does not belong to this merchant',
      );
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const row = await tx.orm.public.Payment.create({
          ...data,
          PaymentMethod: paymentMethod,
        });
        await appendAudit(tx, {
          merchantId: data.merchantId,
          actorType: 'guest',
          action: 'payment.created',
          resourceId: row.id,
          current: 'created',
        });
        return paymentRecord(row);
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // A concurrent request may have inserted the same key after the initial lookup.
      const existing = await this.findByIdempotencyKey(
        data.merchantId,
        data.idempotencyKey,
      );
      if (existing) return existing;
      throw new ConflictException('Payment reference already in use');
    }
  }

  async findByReference(merchantId: string, reference: string) {
    const row = await this.prisma.db.orm.public.Payment.where({
      merchantId,
      reference,
    }).first();
    return row ? paymentRecord(row) : null;
  }

  async findByIdempotencyKey(merchantId: string, idempotencyKey: string) {
    const row = await this.prisma.db.orm.public.Payment.where({
      merchantId,
      idempotencyKey,
    }).first();
    return row ? paymentRecord(row) : null;
  }

  async getTransactions(merchantId: string, filters: PaymentFilters = {}) {
    const bounds = pageBounds(filters);
    const {
      customerId,
      reference,
      status,
      currency,
      paymentGateway,
      paymentMethod,
      createdFrom,
      createdTo,
    } = filters;
    if (createdFrom && createdTo && createdFrom > createdTo)
      throw new BadRequestException(
        'createdFrom must be on or before createdTo',
      );
    let query = this.prisma.db.orm.public.Payment.where({ merchantId });
    if (customerId !== undefined) query = query.where({ customerId });
    if (reference !== undefined) query = query.where({ reference });
    if (status !== undefined) query = query.where({ status });
    if (currency !== undefined) query = query.where({ currency });
    if (paymentGateway !== undefined) query = query.where({ paymentGateway });
    if (paymentMethod !== undefined)
      query = query.where({ PaymentMethod: paymentMethod });
    if (createdFrom) query = query.where((p) => p.createdAt.gte(createdFrom));
    if (createdTo) query = query.where((p) => p.createdAt.lte(createdTo));
    const [{ total }, rows] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy([(p) => p.createdAt.desc(), (p) => p.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(rows.map(transaction), total, bounds);
  }

  async getTransactionDetails(merchantId: string, id: string) {
    const row = await this.prisma.db.orm.public.Payment.where({
      merchantId,
      id,
    }).first();
    return row ? transaction(row) : null;
  }

  async hasSuccessfulPayment({
    reference,
    customerId,
    merchantId,
  }: VerifyPayment) {
    if (!reference || !customerId || !merchantId) return false;

    const { Payment, Customer } = this.prisma.db.orm.public;
    const payment = await Payment.where({
      reference,
      customerId,
      merchantId,
      status: PaymentStatus.Success,
    })
      .select('id')
      .first();
    if (!payment) return false;

    // Payment has separate foreign keys for the customer and the merchant.
    const customer = await Customer.where({ id: customerId, merchantId })
      .select('id')
      .first();
    return customer != null;
  }

  async updatePaymentStatus(data: UpdatePaymentStatus): Promise<void> {
    const { id, merchantId, status } = data;
    if (
      status === PaymentStatus.Success &&
      (!(data.paidAt instanceof Date) ||
        !Number.isFinite(data.paidAt.getTime()))
    ) {
      throw new BadRequestException(
        'Successful payments require a valid paidAt',
      );
    }
    await this.prisma.db.transaction(async (tx) => {
      const payment = tx.orm.public.Payment.where({ merchantId, id });
      const current = await payment.forUpdate().select('status').first();
      if (!current) throw new NotFoundException('Payment not found');
      // Replayed notifications must preserve the original payment timestamp.
      if (current.status === status) return;
      if (
        current.status === PaymentStatus.Reversed ||
        (current.status === PaymentStatus.Success &&
          status !== PaymentStatus.Reversed) ||
        (status === PaymentStatus.Reversed &&
          current.status !== PaymentStatus.Success)
      ) {
        throw new ConflictException('Invalid payment status transition');
      }
      await payment.update(
        data.status === PaymentStatus.Success
          ? { status: data.status, paidAt: data.paidAt }
          : { status },
      );
      await appendAudit(tx, {
        merchantId,
        actorType: 'system',
        action: 'payment.status',
        resourceId: id,
        previous: current.status,
        current: status,
      });
    });
  }
}
