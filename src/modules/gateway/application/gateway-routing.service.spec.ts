import { it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { GatewayRoutingService } from './gateway-routing.service.js';
import { GatewayResolver } from './gateway-resolver.service.js';
import { MerchantProviderRepository } from '../../merchantProvider/domain/repositories/merchant-provider.repository.js';
import { PaymentGateway as G } from '../../payment/domain/enum/payment-gateway.js';
import { PaymentCurrency as C } from '../../payment/domain/enum/payment-currency.js';
import { PaymentMethod as M } from '../../payment/domain/enum/payment-method.js';
it('selects eligible providers, skips unsupported methods and honors explicit selection', async () => {
  const providers = [G.MONNIFY, G.FLUTTERWAVE, G.PAYSTACK].map((provider) => ({
    provider,
    isActive: true,
    isVerified: provider !== G.PAYSTACK,
  }));
  const repo = {
    listActive: vi.fn().mockResolvedValue(providers),
    findByProvider: vi.fn().mockResolvedValue(providers[2]),
  };
  const resolver = {
    resolve: (gateway: G) => ({
      validate: () => {
        if (gateway === G.FLUTTERWAVE) throw new BadRequestException();
      },
    }),
  };
  const router = new GatewayRoutingService(
    repo as unknown as MerchantProviderRepository,
    resolver as unknown as GatewayResolver,
  );
  expect((await router.select('m', M.CARD, C.NGN)).gateway).toBe(G.MONNIFY);
  await expect(router.select('m', M.CARD, C.NGN, G.PAYSTACK)).rejects.toThrow();
  await expect(
    router.select('m', M.CARD, C.NGN, undefined, [G.MONNIFY]),
  ).rejects.toThrow();
});

it('applies configured gateway priority before the default order', async () => {
  const providers = [
    { provider: G.PAYSTACK, priority: 100, isActive: true, isVerified: true },
    { provider: G.MONNIFY, priority: 1, isActive: true, isVerified: true },
  ];
  const router = new GatewayRoutingService(
    {
      listActive: async () => providers,
    } as unknown as MerchantProviderRepository,
    { resolve: () => ({ validate: () => {} }) } as unknown as GatewayResolver,
  );
  expect((await router.select('m', M.CARD, C.NGN)).gateway).toBe(G.MONNIFY);
});
