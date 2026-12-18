import { Injectable, ForbiddenException } from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
@Injectable()
export class PaymentAccess {
  constructor(private readonly merchants: MerchantRepository) {}
  async check(userId: string, merchantId: string) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (
      role !== MerchantRole.OWNER &&
      role !== MerchantRole.ADMIN &&
      role !== MerchantRole.FINANCE
    )
      throw new ForbiddenException('Insufficient payment permissions');
  }
}
