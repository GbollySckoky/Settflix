// Defines available operations and response types
import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { Page, pageBounds } from '../../../common/pagination.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { Pagination } from '../../../common/pagination.js';
import {
  AdminRepository,
  type Directory,
  type MerchantFilters,
  type MerchantAccountStatus,
  type Records,
  type Reconciliations,
  type Transactions,
} from '../domain/admin.repository.js';
function pattern(search: string) {
  return '%' + search.trim().replace(/[\\%_]/g, '\\$&') + '%';
}
@Injectable()
export class PrismaAdminRepository extends AdminRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async staffLogin(email: string) {
    return (
      (await this.prisma.db.orm.public.PlatformAdmin.whereUnique({ email })
        .select(
          'id',
          'role',
          'emailVerified',
          'isActive',
          'passwordHash',
          'updatedAt',
        )
        .first()) ?? null
    );
  }
  async activeStaff(id: string) {
    const staff = await this.prisma.db.orm.public.PlatformAdmin.whereUnique({
      id,
    })
      .select('role', 'email', 'emailVerified', 'isActive', 'updatedAt')
      .first();
    return staff?.isActive && staff.emailVerified
      ? {
          role: staff.role,
          email: staff.email,
          version: staff.updatedAt.getTime(),
        }
      : null;
  }
  async overview() {
    const { User, Merchant, Payment } = this.prisma.db.orm.public;
    const [users, merchants, transactions, successfulPayments, failedPayments] =
      await Promise.all([
        User.aggregate((a) => ({ total: a.count() })).then((row) => row.total),
        Merchant.aggregate((a) => ({ total: a.count() })).then(
          (row) => row.total,
        ),
        Payment.aggregate((a) => ({ total: a.count() })).then(
          (row) => row.total,
        ),
        Payment.where({ status: 'success' })
          .aggregate((a) => ({ total: a.count() }))
          .then((row) => row.total),
        Payment.where({ status: 'failed' })
          .aggregate((a) => ({ total: a.count() }))
          .then((row) => row.total),
      ]);
    return {
      users,
      merchants,
      transactions,
      successfulPayments,
      failedPayments,
    };
  }
  async users(filters: Directory) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.User.where({});
    if (filters.search?.trim()) {
      const term = pattern(filters.search);
      q = q.where((row) =>
        or(
          row.firstName.ilike(term),
          row.lastName.ilike(term),
          row.email.ilike(term),
        ),
      );
    }

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'firstName',
          'lastName',
          'email',
          'emailVerified',
          'isSuspended',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async user(id: string) {
    return (
      (await this.prisma.db.orm.public.User.whereUnique({ id })
        .select(
          'id',
          'firstName',
          'lastName',
          'email',
          'emailVerified',
          'isSuspended',
          'createdAt',
        )
        .first()) ?? null
    );
  }
  async merchants(filters: MerchantFilters) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.Merchant.where({});
    if (filters.status) q = q.where({ status: filters.status });
    if (filters.search?.trim()) {
      const term = pattern(filters.search);
      q = q.where((row) => row.businessName.ilike(term));
    }

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'businessName',
          'status',
          'country',
          'website',
          'createdById',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async merchantMembers(merchantId: string, filters: Pagination) {
    const bounds = pageBounds(filters);
    const q = this.prisma.db.orm.public.MerchantMember.where({ merchantId });
    const [{ total }, data] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select('id', 'merchantId', 'userId', 'role', 'createdAt')
        .all(),
    ]);
    return new Page(data, total, bounds);
  }
  async setMerchantStatus(
    id: string,
    status: MerchantAccountStatus,
    actorId: string,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      const previous = status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
      const table = tx.orm.public.Merchant;
      const changed = await table
        .where({ id, status: previous })
        .updateAll({ status });
      const row = await table
        .whereUnique({ id })
        .select(
          'id',
          'businessName',
          'status',
          'country',
          'website',
          'createdById',
          'createdAt',
        )
        .first();
      if (!row) throw new NotFoundException('Merchant not found');
      if (changed.length === 0)
        throw new ConflictException('Merchant is already ' + status);
      await appendAudit(tx, {
        merchantId: id,
        actorId,
        actorType: 'platform_admin',
        resourceId: id,
        action:
          status === 'ACTIVE' ? 'merchant.reactivated' : 'merchant.suspended',
        previous,
        current: status,
      });
      return row;
    });
  }
  async merchant(id: string) {
    return (
      (await this.prisma.db.orm.public.Merchant.whereUnique({ id })
        .select(
          'id',
          'businessName',
          'status',
          'country',
          'website',
          'createdById',
          'createdAt',
        )
        .first()) ?? null
    );
  }
  async transactions(filters: Transactions) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.Payment.where({});
    const { merchantId, from, to } = filters;
    if (merchantId) q = q.where({ merchantId });
    if (from) q = q.where((row) => row.createdAt.gte(new Date(from)));
    if (to) q = q.where((row) => row.createdAt.lte(new Date(to)));
    if (filters.status) q = q.where({ status: filters.status });
    if (filters.reference) q = q.where({ reference: filters.reference });
    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'merchantId',
          'customerId',
          'reference',
          'amount',
          'currency',
          'status',
          'paymentGateway',
          'paidAt',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async refunds(filters: Records) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.Refund.where({});
    const { merchantId, from, to } = filters;
    if (merchantId) q = q.where({ merchantId });
    if (from) q = q.where((row) => row.createdAt.gte(new Date(from)));
    if (to) q = q.where((row) => row.createdAt.lte(new Date(to)));

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'merchantId',
          'paymentId',
          'requestedById',
          'amount',
          'currency',
          'gateway',
          'status',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async settlements(filters: Records) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.Settlement.where({});
    const { merchantId, from, to } = filters;
    if (merchantId) q = q.where({ merchantId });
    if (from) q = q.where((row) => row.createdAt.gte(new Date(from)));
    if (to) q = q.where((row) => row.createdAt.lte(new Date(to)));

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'merchantId',
          'reference',
          'gateway',
          'currency',
          'grossAmount',
          'feeAmount',
          'netAmount',
          'status',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async reconciliations(filters: Reconciliations) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.Reconciliation.where({});
    if (filters.outcome) q = q.where({ outcome: filters.outcome });
    const { merchantId, from, to } = filters;
    if (merchantId) q = q.where({ merchantId });
    if (from) q = q.where((row) => row.createdAt.gte(new Date(from)));
    if (to) q = q.where((row) => row.createdAt.lte(new Date(to)));

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'merchantId',
          'paymentId',
          'gateway',
          'paymentStatus',
          'outcome',
          'expectedAmount',
          'expectedCurrency',
          'gatewayAmount',
          'gatewayCurrency',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
  async auditLogs(filters: Records) {
    const bounds = pageBounds(filters);
    let q = this.prisma.db.orm.public.AuditLog.where({});
    const { merchantId, from, to } = filters;
    if (merchantId) q = q.where({ merchantId });
    if (from) q = q.where((row) => row.createdAt.gte(new Date(from)));
    if (to) q = q.where((row) => row.createdAt.lte(new Date(to)));

    const [{ total }, rows] = await Promise.all([
      q.aggregate((a) => ({ total: a.count() })),
      q
        .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select(
          'id',
          'merchantId',
          'action',
          'actorType',
          'actorId',
          'resourceId',
          'previous',
          'current',
          'createdAt',
        )
        .all(),
    ]);
    return new Page(rows, total, bounds);
  }
}
