import { GatewayRoutingService } from './application/gateway-routing.service.js';
import { MerchantProviderModule } from '../merchantProvider/merchant-provider.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GatewayResolver } from './application/gateway-resolver.service.js';
import { PaystackAdapter } from './infrastructure/paystack.adapter.js';
import { FlutterwaveAdapter } from './infrastructure/flutterwave.adapter.js';
import { MonnifyAdapter } from './infrastructure/monnify.adapter.js';
@Module({
  imports: [ConfigModule, MerchantProviderModule],
  providers: [
    GatewayRoutingService,
    GatewayResolver,
    PaystackAdapter,
    FlutterwaveAdapter,
    MonnifyAdapter,
  ],
  exports: [GatewayResolver, GatewayRoutingService],
})
export class GatewayModule {}
