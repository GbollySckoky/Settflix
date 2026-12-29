import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import {
  RoutingRuleRepository,
  type RoutingRuleInput,
} from '../domain/routing-rule.repository.js';

@Injectable()
export class RoutingRuleService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly rules: RoutingRuleRepository,
  ) {}
  private async owner(userId: string, merchantId: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage routing rules',
      );
  }
  private validate(input: Partial<RoutingRuleInput>) {
    if (
      input.priority !== undefined &&
      (!Number.isInteger(input.priority) ||
        input.priority < 1 ||
        input.priority > 1000)
    )
      throw new BadRequestException(
        'Priority must be an integer from 1 through 1000',
      );
  }
  async list(userId: string, merchantId: string) {
    await this.owner(userId, merchantId);
    return this.rules.list(merchantId);
  }
  async create(userId: string, merchantId: string, input: RoutingRuleInput) {
    await this.owner(userId, merchantId);
    this.validate(input);
    return this.rules.create(merchantId, userId, input);
  }
  async update(
    userId: string,
    merchantId: string,
    id: string,
    input: Partial<RoutingRuleInput>,
  ) {
    await this.owner(userId, merchantId);
    this.validate(input);
    return this.rules.update(merchantId, userId, id, input);
  }
  async remove(userId: string, merchantId: string, id: string) {
    await this.owner(userId, merchantId);
    await this.rules.remove(merchantId, userId, id);
    return { id, deleted: true };
  }
}
