import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MerchantRole } from '../../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../../merchant/domain/repository/merchant.repository.js';

import type { InitializePayment } from '../../domain/entities/payment.entity.js';

type Order = Omit<
  InitializePayment,
  'customerId' | 'paymentGateway' | 'paymentMethod'
>;
const audience = 'settlix-guest-checkout-v2';

@Injectable()
export class CheckoutSessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly merchants: MerchantRepository,
  ) {}
  async create(
    userId: string,
    merchantId: string,
    input: Omit<Order, 'merchantId'>,
  ) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role !== MerchantRole.OWNER && role !== MerchantRole.ADMIN)
      throw new ForbiddenException(
        'Insufficient permissions to create checkout sessions',
      );
    const checkoutToken = this.jwt.sign(
      { order: { ...input, merchantId } },
      { audience, expiresIn: '15m', algorithm: 'HS256' },
    );
    return { checkoutToken, expiresInSeconds: 900 };
  }
  read(merchantId: string, token: string): Order {
    try {
      const { order } = this.jwt.verify<{ order: Order }>(token, {
        audience,
        algorithms: ['HS256'],
      });
      if (order?.merchantId === merchantId) return order;
    } catch {
      // Return the same error for malformed and expired tokens.
    }
    throw new UnauthorizedException('Invalid or expired checkout session');
  }
}
