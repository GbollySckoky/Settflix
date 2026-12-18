import { TransactionMail } from '../../../infrastructure/mail/transaction-mail.js';
import { SETTLEMENT_MAIL } from '../../../infrastructure/mail/mail.queue.js';
import { Injectable, ForbiddenException } from '@nestjs/common';
import { PaymentAccess } from '../../payment/application/payment-access.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { SettlementRepository, type BatchInput } from '../domain/settlement.js';
import type { Pagination } from '../../../common/pagination.js';
@Injectable()
export class SettlementService {
  constructor(
    private readonly notifications: TransactionMail,
    private readonly access: PaymentAccess,
    private readonly merchants: MerchantRepository,
    private readonly settlements: SettlementRepository,
  ) {}
  private async checkWrite(userId: string, merchantId: string) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role !== MerchantRole.OWNER && role !== MerchantRole.FINANCE)
      throw new ForbiddenException('Owner or finance role required');
  }
  async create(userId: string, merchantId: string, input: BatchInput) {
    await this.checkWrite(userId, merchantId);
    const batch = await this.settlements.create(merchantId, userId, input);
    await this.notifications.notify({
      kind: SETTLEMENT_MAIL,
      merchantId,
      id: batch.id,
      status: 'pending',
    });
    return batch;
  }
  async report(userId: string, merchantId: string, id: string, amount: string) {
    await this.checkWrite(userId, merchantId);
    const { batch, changed } = await this.settlements.report(
      merchantId,
      userId,
      id,
      amount,
    );
    if (changed)
      await this.notifications.notify({
        kind: SETTLEMENT_MAIL,
        merchantId,
        id,
        status: batch.status,
      });
    return batch;
  }
  async list(userId: string, merchantId: string, filters: Pagination) {
    await this.access.check(userId, merchantId);
    return this.settlements.list(merchantId, filters);
  }
  async details(userId: string, merchantId: string, id: string) {
    await this.access.check(userId, merchantId);
    return this.settlements.details(merchantId, id);
  }
}
