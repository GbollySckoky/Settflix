import { randomUUID } from 'node:crypto';
import { GatewayResolver } from '../../../gateway/application/gateway-resolver.service.js';
import {
  CheckoutCustomerUseCase,
  type GuestDetails,
} from '../../../customer/application/use-case/checkout-customer.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';
import { ConflictException, Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { CheckoutSessionService } from './create-checkout-session.use-case.js';
import { MerchantProviderRepository } from '../../../merchantProvider/domain/repositories/merchant-provider.repository.js';
import type {
  GetTransaction,
  InitializePayment,
} from '../../domain/entities/payment.entity.js';
import type { PaymentInterface } from '../../domain/interface/payment.interface.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';

type PaymentInput = Omit<InitializePayment, 'merchantId'>;

// PostgreSQL can return 10 as 10.00. Compare decimal strings without rounding.
function decimal(amount: string) {
  const [whole, fraction = ''] = amount.split('.');
  return whole.replace(/^0+(?=\d)/, '') + '.' + fraction.padEnd(2, '0');
}

function paymentResult(
  payment: PaymentInterface,
  input: PaymentInput,
): Pick<
  GetTransaction,
  | 'reference'
  | 'amount'
  | 'currency'
  | 'status'
  | 'paymentGateway'
  | 'paymentMethod'
> {
  if (
    payment.customerId !== input.customerId ||
    payment.reference !== input.reference ||
    decimal(payment.amount) !== decimal(input.amount) ||
    payment.currency !== input.currency ||
    payment.paymentGateway !== input.paymentGateway ||
    payment.paymentMethod !== input.paymentMethod ||
    !isDeepStrictEqual(payment.metadata, input.metadata)
  ) {
    throw new ConflictException(
      'Idempotency key already used for a different payment',
    );
  }
  const { reference, amount, currency, status, paymentGateway, paymentMethod } =
    payment;
  return { reference, amount, currency, status, paymentGateway, paymentMethod };
}

@Injectable()
export class InitializePaymentUseCase {
  constructor(
    private readonly gateways: GatewayResolver,
    private readonly customers: CheckoutCustomerUseCase,
    private readonly attempts: PaymentAttemptRepository,
    private readonly payments: PaymentRepository,
    private readonly sessions: CheckoutSessionService,
    private readonly providers: MerchantProviderRepository,
  ) {}

  async initializePayment(
    merchantId: string,
    {
      customer: details,
      checkoutToken,
      paymentGateway,
      paymentMethod,
    }: Pick<PaymentInput, 'paymentGateway' | 'paymentMethod'> & {
      customer: GuestDetails;
      checkoutToken: string;
    },
  ) {
    const order = this.sessions.read(merchantId, checkoutToken);

    const existing = await this.payments.findByIdempotencyKey(
      merchantId,
      order.idempotencyKey,
    );
    const previous =
      existing &&
      paymentResult(existing, {
        ...order,
        paymentGateway,
        paymentMethod,
        customerId: existing.customerId,
      });
    if (existing)
      await this.customers.assertSameEmail(
        merchantId,
        existing.customerId,
        details.email,
      );

    if (previous && !['created', 'pending'].includes(previous.status))
      return previous;
    const gateway = this.gateways.resolve(paymentGateway);

    const provider = await this.providers.findByProvider(
      merchantId,
      paymentGateway,
    );
    if (!provider?.isActive || !provider.isVerified)
      throw new ConflictException(
        'Payment provider is unavailable for this merchant',
      );

    gateway.validate(paymentMethod, order.currency);
    const customerId =
      existing?.customerId ??
      (await this.customers.resolve(merchantId, details)).id;
    const input = { ...order, paymentGateway, paymentMethod, customerId };
    const payment = existing ?? (await this.payments.initialize(input));
    const result = previous ?? paymentResult(payment, input);
    if (!['created', 'pending'].includes(payment.status)) return result;
    if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now())
      throw new ConflictException('Payment expired');
    const latest = await this.attempts.getLatestPaymentAttempt(
      merchantId,
      payment.id,
    );
    if (latest) {
      if (
        latest.status === 'pending' &&
        latest.checkoutUrl &&
        latest.merchantProviderId === provider.id
      )
        return {
          ...result,
          status: 'pending',
          checkoutUrl: latest.checkoutUrl,
        };
      throw new ConflictException(
        'Existing attempt must be verified before retrying',
      );
    }
    const attempt = await this.attempts.createPaymentAttempt(merchantId, {
      paymentId: payment.id,
      merchantProviderId: provider.id,
      attemptNumber: 1,
      paymentGateway,
      paymentMethod,
      reference: randomUUID(),
    });
    // Ambiguous timeouts leave a pending attempt. Never issue a second charge on replay.
    const checkout = await gateway.initialize({
      reference: attempt.reference,
      amount: payment.amount,
      currency: payment.currency,
      paymentMethod,
      email: details.email,
      name: details.firstName + ' ' + details.lastName,
    });
    await this.attempts.recordGatewayResult(merchantId, {
      paymentId: payment.id,
      attemptId: attempt.id,
      status: 'pending',
      ...checkout,
    });
    return { ...result, status: 'pending', checkoutUrl: checkout.checkoutUrl };
  }
}
