import type { PaymentCurrency } from '../../payment/domain/enum/payment-currency.js';
import type { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
import type { PaymentMethod } from '../../payment/domain/enum/payment-method.js';
import type { RoutingStrategy } from './routing-strategy.js';

export interface RoutingRule {
  id: string;
  merchantId: string;
  name: string;
  strategy: `${RoutingStrategy}`;
  gateway: `${PaymentGateway}` | null;
  currency: `${PaymentCurrency}` | null;
  method: `${PaymentMethod}` | null;
  priority: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export type RoutingRuleInput = Pick<
  RoutingRule,
  'name' | 'strategy' | 'priority'
> &
  Partial<Pick<RoutingRule, 'gateway' | 'currency' | 'method' | 'isActive'>>;

export abstract class RoutingRuleRepository {
  abstract list(merchantId: string): Promise<RoutingRule[]>;
  abstract create(
    merchantId: string,
    userId: string,
    input: RoutingRuleInput,
  ): Promise<RoutingRule>;
  abstract update(
    merchantId: string,
    userId: string,
    id: string,
    input: Partial<RoutingRuleInput>,
  ): Promise<RoutingRule>;
  abstract remove(
    merchantId: string,
    userId: string,
    id: string,
  ): Promise<void>;
}
