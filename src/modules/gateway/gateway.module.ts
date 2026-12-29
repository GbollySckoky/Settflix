import { GatewayRoutingService } from './application/gateway-routing.service.js';
import { MerchantProviderModule } from '../merchantProvider/merchant-provider.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GatewayResolver } from './application/gateway-resolver.service.js';
import { PaystackAdapter } from './infrastructure/paystack.adapter.js';
import { FlutterwaveAdapter } from './infrastructure/flutterwave.adapter.js';
import { MonnifyAdapter } from './infrastructure/monnify.adapter.js';
import { ProviderConnectionController } from './presentation/provider-connection.controller.js';
import { ProviderConnectionService } from './application/provider-connection.service.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { RoutingModule } from '../routing/routing.module.js';
@Module({
  imports: [
    ConfigModule,
    MerchantModule,
    MerchantProviderModule,
    RoutingModule,
  ],
  controllers: [ProviderConnectionController],
  providers: [
    GatewayRoutingService,
    ProviderConnectionService,
    GatewayResolver,
    PaystackAdapter,
    FlutterwaveAdapter,
    MonnifyAdapter,
  ],
  exports: [GatewayResolver, GatewayRoutingService],
})
export class GatewayModule {}
