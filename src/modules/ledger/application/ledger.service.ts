import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import {
  LedgerRepository,
  type EntryFilters,
  type JournalPostInput,
} from '../domain/repositories/ledger.repository.js';
import type { CreateAccount } from '../domain/entities/ledger.entity.js';
import type { Pagination } from '../../../common/pagination.js';
@Injectable()
export class LedgerService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly ledger: LedgerRepository,
  ) {}
  private async check(userId: string, merchantId: string, write = false) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (
      role === MerchantRole.OWNER ||
      (!write && role === MerchantRole.FINANCE)
    )
      return;
    throw new ForbiddenException('Insufficient ledger permissions');
  }
  async createAccount(userId: string, merchantId: string, data: CreateAccount) {
    await this.check(userId, merchantId, true);
    return this.ledger.createAccount(merchantId, data, userId);
  }
  async postJournal(
    userId: string,
    merchantId: string,
    input: JournalPostInput,
  ) {
    await this.check(userId, merchantId, true);
    if (input.entries.length < 2)
      throw new BadRequestException('A journal requires at least two entries');
    const cents = (amount: string) => {
      if (
        !/^\d{1,14}(?:\.\d{1,2})?$/.test(amount) ||
        /^0+(?:\.0+)?$/.test(amount)
      )
        throw new BadRequestException(
          'Journal amounts must be positive decimal strings',
        );
      const [whole, fraction = ''] = amount.split('.');
      return BigInt(whole + fraction.padEnd(2, '0'));
    };
    const totals = input.entries.reduce(
      (sum, entry) => {
        const amount = cents(entry.amount);
        return {
          debit: sum.debit + (entry.direction === 'DEBIT' ? amount : 0n),
          credit: sum.credit + (entry.direction === 'CREDIT' ? amount : 0n),
        };
      },
      { debit: 0n, credit: 0n },
    );
    if (totals.debit !== totals.credit)
      throw new BadRequestException('Journal debits and credits must balance');
    return this.ledger.postJournal(merchantId, userId, input);
  }
  async accounts(userId: string, merchantId: string, filters: Pagination) {
    await this.check(userId, merchantId);
    return this.ledger.accounts(merchantId, filters);
  }
  async journals(userId: string, merchantId: string, filters: Pagination) {
    await this.check(userId, merchantId);
    return this.ledger.journals(merchantId, filters);
  }
  async entries(userId: string, merchantId: string, filters: EntryFilters) {
    await this.check(userId, merchantId);
    return this.ledger.entries(merchantId, filters);
  }
}
