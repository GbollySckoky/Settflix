import { ForbiddenException, Injectable } from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import {
  LedgerRepository,
  type EntryFilters,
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
