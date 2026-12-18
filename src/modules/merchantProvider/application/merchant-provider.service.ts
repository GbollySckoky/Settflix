import { Injectable, ForbiddenException } from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantProviderRepository } from '../domain/repositories/merchant-provider.repository.js';
import type { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
@Injectable()
export class MerchantProviderService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly providers: MerchantProviderRepository,
  ) {}
  private async check(userId: string, merchantId: string, write: boolean) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role == null || (write && role !== MerchantRole.OWNER))
      throw new ForbiddenException('Insufficient provider permissions');
  }
  async list(userId: string, merchantId: string) {
    await this.check(userId, merchantId, false);
    return this.providers.list(merchantId);
  }
  async register(userId: string, merchantId: string, provider: PaymentGateway) {
    await this.check(userId, merchantId, true);
    return this.providers.connect(merchantId, provider, userId);
  }
  async setActive(
    userId: string,
    merchantId: string,
    id: string,
    isActive: boolean,
  ) {
    await this.check(userId, merchantId, true);
    return this.providers.setActive(merchantId, id, isActive, userId);
  }
}
