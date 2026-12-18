import { Injectable, BadRequestException } from '@nestjs/common';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import type { PaymentGatewayPort } from '../domain/payment-gateway.port.js';
import { PaystackAdapter } from '../infrastructure/paystack.adapter.js';
import { FlutterwaveAdapter } from '../infrastructure/flutterwave.adapter.js';
import { MonnifyAdapter } from '../infrastructure/monnify.adapter.js';
@Injectable()
export class GatewayResolver {
  constructor(
    private readonly paystack: PaystackAdapter,
    private readonly flutterwave: FlutterwaveAdapter,
    private readonly monnify: MonnifyAdapter,
  ) {}
  resolve(gateway: PaymentGateway): PaymentGatewayPort {
    switch (gateway) {
      case PaymentGateway.PAYSTACK:
        return this.paystack;
      case PaymentGateway.FLUTTERWAVE:
        return this.flutterwave;
      case PaymentGateway.MONNIFY:
        return this.monnify;
      default:
        throw new BadRequestException('Unknown payment gateway');
    }
  }
}
