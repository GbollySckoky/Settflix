import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { isUniqueViolation } from '../../../../infrastructure/database/unique-violation.js';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../../common/pagination.js';
import {
  LedgerRepository,
  type EntryFilters,
} from '../../domain/repositories/ledger.repository.js';
import type { CreateAccount } from '../../domain/entities/ledger.entity.js';
@Injectable()
export class PrismaLedgerRepository extends LedgerRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async createAccount(
    merchantId: string,
    { name, code, type, currency, merchantProviderId }: CreateAccount,
    userId: string,
  ) {
    const { MerchantProvider } = this.prisma.db.orm.public;
    if (
      merchantProviderId &&
      !(await MerchantProvider.where({
        merchantId,
        id: merchantProviderId,
      }).first())
    )
      throw new NotFoundException('Provider not found');
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const account = await tx.orm.public.LedgerAccount.create({
          merchantId,
          name: name.trim(),
          code: code.trim(),
          type,
          currency,
          merchantProviderId,
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'ledger.account_created',
          resourceId: account.id,
          current: type,
        });
        return account;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Account code already exists for this currency',
        );
      throw error;
    }
  }
  async accounts(merchantId: string, filters: Pagination) {
    const bounds = pageBounds(filters);
    const query = this.prisma.db.orm.public.LedgerAccount.where({ merchantId });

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
  async journals(merchantId: string, filters: Pagination) {
    const bounds = pageBounds(filters);
    const query = this.prisma.db.orm.public.JournalEntry.where({
      merchantId,
    }).select(
      'id',
      'merchantId',
      'paymentId',
      'reference',
      'description',
      'type',
      'currency',
      'createdAt',
    );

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
  async entries(merchantId: string, filters: EntryFilters) {
    const bounds = pageBounds(filters);
    let query = this.prisma.db.orm.public.LedgerEntry.where({ merchantId });
    if (filters.ledgerAccountId)
      query = query.where({ ledgerAccountId: filters.ledgerAccountId });
    if (filters.journalEntryId)
      query = query.where({ journalEntryId: filters.journalEntryId });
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
