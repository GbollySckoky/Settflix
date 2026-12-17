import { ForbiddenException, Injectable } from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';

@Injectable()
export class CustomerAccess {
  constructor(private readonly merchants: MerchantRepository) {}

  async check(
    userId: string,
    merchantId: string,
    action: 'read' | 'write' | 'delete',
  ) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role === MerchantRole.OWNER) return;
    if (action === 'read' && role != null) return;
    if (action === 'write' && role === MerchantRole.ADMIN) return;
    throw new ForbiddenException('Insufficient customer permissions');
  }
}
