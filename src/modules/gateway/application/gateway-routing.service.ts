import {
  Injectable,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GatewayResolver } from './gateway-resolver.service.js';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import type { PaymentMethod } from '../../payment/domain/enum/payment-method.js';
import type { PaymentCurrency } from '../../payment/domain/enum/payment-currency.js';
import { MerchantProviderRepository } from '../../merchantProvider/domain/repositories/merchant-provider.repository.js';

@Injectable()
export class GatewayRoutingService {
  constructor(
    private readonly providers: MerchantProviderRepository,
    private readonly resolver: GatewayResolver,
  ) {}
  async select(
    merchantId: string,
    method: PaymentMethod,
    currency: PaymentCurrency,
    requested?: PaymentGateway,
    excluded: PaymentGateway[] = [],
  ) {
    const providers = requested
      ? [await this.providers.findByProvider(merchantId, requested)]
      : await this.providers.listActive(merchantId);
    const rank = (gateway: PaymentGateway) =>
      providers.find((p) => p?.provider === gateway)?.priority ?? 100;
    for (const gateway of Object.values(PaymentGateway).sort(
      (a, b) => rank(a) - rank(b),
    )) {
      if (excluded.includes(gateway)) continue;
      const provider = providers.find(
        (p) => p?.provider === gateway && p.isActive && p.isVerified,
      );
      if (!provider) continue;
      const adapter = this.resolver.resolve(gateway);
      try {
        adapter.validate(method, currency);
      } catch (error) {
        if (
          requested ||
          !(
            error instanceof BadRequestException ||
            error instanceof ServiceUnavailableException
          )
        )
          throw error;
        continue;
      }
      return { gateway, provider, adapter };
    }
    throw new ConflictException(
      'No eligible gateway available for this payment',
    );
  }
}
