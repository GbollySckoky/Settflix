import type { PaymentCurrency } from '../../../payment/domain/enum/payment-currency.js';
import type {
  LedgerAccountType,
  LedgerDirection,
  JournalEntryType,
} from '../enum/ledger.js';
interface RecordBase {
  id: string;
  merchantId: string;
  createdAt: Date;
}
export interface LedgerAccount extends RecordBase {
  merchantProviderId: string | null;
  name: string;
  code: string;
  type: `${LedgerAccountType}`;
  currency: `${PaymentCurrency}`;
  isActive: boolean;
  updatedAt: Date;
}
export type CreateAccount = Pick<
  LedgerAccount,
  'name' | 'code' | 'type' | 'currency'
> & { merchantProviderId?: string };

export interface JournalEntry extends RecordBase {
  paymentId: string | null;
  reference: string;
  idempotencyKey: string;
  description: string;
  type: `${JournalEntryType}`;
  currency: `${PaymentCurrency}`;
  metadata: unknown;
}
export interface LedgerEntry extends RecordBase {
  journalEntryId: string;
  ledgerAccountId: string;
  amount: string;
  direction: `${LedgerDirection}`;
  description: string | null;
}
