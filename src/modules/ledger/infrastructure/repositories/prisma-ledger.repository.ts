import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { isUniqueViolation } from '../../../../infrastructure/database/unique-violation.js';
import { createHash } from 'node:crypto';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../../common/pagination.js';
import {
  LedgerRepository,
  type EntryFilters,
  type JournalPostInput,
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

  async postJournal(
    merchantId: string,
    userId: string,
    input: JournalPostInput,
  ) {
    const payloadHash = createHash('sha256')
      .update(JSON.stringify(input))
      .digest('hex');
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const { LedgerAccount, JournalEntry, LedgerEntry } = tx.orm.public;
        const accountIds = [
          ...new Set(input.entries.map((entry) => entry.ledgerAccountId)),
        ];
        const accounts = await LedgerAccount.where({ merchantId })
          .where((account) => account.id.in(accountIds))
          .all();
        if (
          accounts.length !== accountIds.length ||
          accounts.some(
            (account) =>
              !account.isActive || account.currency !== input.currency,
          )
        )
          throw new ConflictException(
            'Every journal account must be active and use the journal currency',
          );
        const prior = await JournalEntry.where({
          merchantId,
          idempotencyKey: input.idempotencyKey,
        }).first();
        if (prior) {
          if (
            (prior.metadata as { payloadHash?: string } | null)?.payloadHash !==
            payloadHash
          )
            throw new ConflictException(
              'Journal idempotency key was used for different entries',
            );
          const entries = await LedgerEntry.where({
            merchantId,
            journalEntryId: prior.id,
          }).all();
          return { ...prior, entries };
        }
        const journal = await JournalEntry.create({
          merchantId,
          paymentId: input.paymentId,
          reference: input.reference.trim(),
          idempotencyKey: input.idempotencyKey,
          description: input.description.trim(),
          type: input.type,
          currency: input.currency,
          metadata: { payloadHash },
        });
        const entries = [];
        for (const entry of input.entries)
          entries.push(
            await LedgerEntry.create({
              merchantId,
              journalEntryId: journal.id,
              ledgerAccountId: entry.ledgerAccountId,
              amount: entry.amount,
              direction: entry.direction,
              description: entry.description?.trim(),
            }),
          );
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'ledger.journal_posted',
          resourceId: journal.id,
          current: input.type,
        });
        return { ...journal, entries };
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Journal reference or idempotency key already exists',
        );
      throw error;
    }
  }
}
