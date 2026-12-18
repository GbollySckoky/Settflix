import { ForbiddenException, Injectable } from '@nestjs/common';

import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';

@Injectable()
export class CustomerAccess {
  constructor(private readonly merchants: MerchantRepository) {}

  async check(userId: string, merchantId: string) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role == null)
      throw new ForbiddenException('Insufficient customer permissions');
  }
}
