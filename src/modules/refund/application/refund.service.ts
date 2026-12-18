import {
  Injectable,
  ForbiddenException,
  ConflictException,
  BadGatewayException,
} from '@nestjs/common';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { PaymentAccess } from '../../payment/application/payment-access.js';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import { GatewayResolver } from '../../gateway/application/gateway-resolver.service.js';
import {
  RefundRepository,
  type RefundInput,
} from '../domain/refund.repository.js';

@Injectable()
export class RefundService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly access: PaymentAccess,
    private readonly refunds: RefundRepository,
    private readonly gateways: GatewayResolver,
  ) {}
  async request(userId: string, merchantId: string, input: RefundInput) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can request a refund',
      );
    const { refund, created } = await this.refunds.reserve(
      merchantId,
      userId,
      input,
      (gateway, total, currency) =>
        this.gateways
          .resolve(gateway)
          .validateRefund(input.amount, total, currency),
    );
    if (!created) return refund;
    const adapter = this.gateways.resolve(refund.gateway as PaymentGateway);
    let response;
    try {
      response = await adapter.refund(refund);
    } catch (error) {
      // Never re-submit when the provider may already have accepted this refund.
      const saved = await this.refunds.update(merchantId, refund.id, {
        status: 'unknown',
        providerRefundId: null,
      });
      if (error instanceof BadGatewayException) return saved;
      throw error;
    }
    return this.refunds.update(merchantId, refund.id, response);
  }
  async refresh(userId: string, merchantId: string, id: string) {
    await this.access.check(userId, merchantId);
    const refund = await this.refunds.get(merchantId, id);
    if (['processed', 'failed'].includes(refund.status)) return refund;
    const remoteId =
      refund.providerRefundId ??
      (refund.gateway === PaymentGateway.MONNIFY ? refund.id : null);
    if (!remoteId)
      throw new ConflictException(
        'Provider refund ID unavailable. Reconcile with the provider before proceeding.',
      );
    const response = await this.gateways
      .resolve(refund.gateway as PaymentGateway)
      .refundStatus(refund, remoteId);
    if (response.providerRefundId !== remoteId)
      throw new BadGatewayException('Refund identifier mismatch');
    return this.refunds.update(merchantId, id, response);
  }
  async get(userId: string, merchantId: string, id: string) {
    await this.access.check(userId, merchantId);
    return this.refunds.get(merchantId, id);
  }
  async list(
    userId: string,
    merchantId: string,
    filters: Parameters<RefundRepository['list']>[1],
  ) {
    await this.access.check(userId, merchantId);
    return this.refunds.list(merchantId, filters);
  }
}
