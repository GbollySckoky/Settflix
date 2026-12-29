import type { Page, Pagination } from '../../../../common/pagination.js';
import type {
  LedgerAccount,
  JournalEntry,
  LedgerEntry,
  CreateAccount,
} from '../entities/ledger.entity.js';
export type EntryFilters = Pagination &
  Partial<Pick<LedgerEntry, 'ledgerAccountId' | 'journalEntryId'>>;
export type JournalPostInput = {
  paymentId?: string;
  reference: string;
  idempotencyKey: string;
  description: string;
  type: JournalEntry['type'];
  currency: JournalEntry['currency'];
  entries: Array<{
    ledgerAccountId: string;
    amount: string;
    direction: LedgerEntry['direction'];
    description?: string;
  }>;
};
export abstract class LedgerRepository {
  abstract createAccount(
    merchantId: string,
    data: CreateAccount,
    userId: string,
  ): Promise<LedgerAccount>;
  abstract accounts(
    merchantId: string,
    filters: Pagination,
  ): Promise<Page<LedgerAccount>>;
  abstract journals(
    merchantId: string,
    filters: Pagination,
  ): Promise<Page<Omit<JournalEntry, 'idempotencyKey' | 'metadata'>>>;
  abstract entries(
    merchantId: string,
    filters: EntryFilters,
  ): Promise<Page<LedgerEntry>>;
  abstract postJournal(
    merchantId: string,
    userId: string,
    input: JournalPostInput,
  ): Promise<JournalEntry & { entries: LedgerEntry[] }>;
}
