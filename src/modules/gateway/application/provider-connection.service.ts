import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantProviderRepository } from '../../merchantProvider/domain/repositories/merchant-provider.repository.js';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { GatewayResolver } from './gateway-resolver.service.js';

@Injectable()
export class ProviderConnectionService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly providers: MerchantProviderRepository,
    private readonly gateways: GatewayResolver,
  ) {}

  async verify(userId: string, merchantId: string, providerId: string) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role !== MerchantRole.OWNER)
      throw new ForbiddenException('Only the merchant owner can verify a provider');

    const provider = await this.providers.findById(merchantId, providerId);
    if (!provider) throw new NotFoundException('Provider not found');

    await this.gateways
      .resolve(provider.provider as PaymentGateway)
      .verifyCredentials();
    return this.providers.setVerified(merchantId, providerId, true);
  }
}
