import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
  BadRequestException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';

// Existing payments can still be verified and reconciled during a suspension.
@Injectable()
export class ActiveMerchantGuard implements CanActivate {
  constructor(private readonly merchants: MerchantRepository) {}
  canActivate(context: ExecutionContext) {
    const { merchantId } = context
      .switchToHttp()
      .getRequest<{ params: { merchantId: string } }>().params;
    if (!isUUID(merchantId))
      throw new BadRequestException('Invalid merchant ID');
    return this.merchants.canAcceptPayments(merchantId);
  }
}
