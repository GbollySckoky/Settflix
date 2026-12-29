import { randomUUID } from 'node:crypto';
import { GatewayRoutingService } from '../../../gateway/application/gateway-routing.service.js';
import {
  CheckoutCustomerUseCase,
  type GuestDetails,
} from '../../../customer/application/use-case/checkout-customer.js';
import { PaymentAttemptRepository } from '../../domain/repository/payment-attempt.repository.js';
import { ConflictException, Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { CheckoutSessionService } from './create-checkout-session.use-case.js';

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
    private readonly routing: GatewayRoutingService,
    private readonly customers: CheckoutCustomerUseCase,
    private readonly attempts: PaymentAttemptRepository,
    private readonly payments: PaymentRepository,
    private readonly sessions: CheckoutSessionService,
  ) {}

  async initializePayment(
    merchantId: string,
    {
      customer: details,
      checkoutToken,
      paymentGateway: requested,
      paymentMethod,
    }: Pick<PaymentInput, 'paymentMethod'> & {
      paymentGateway?: PaymentInput['paymentGateway'];
      customer: GuestDetails;
      checkoutToken: string;
    },
    retry = false,
  ) {
    const order = await this.sessions.read(merchantId, checkoutToken);

    const existing = await this.payments.findByIdempotencyKey(
      merchantId,
      order.idempotencyKey,
    );
    const previous =
      existing &&
      paymentResult(existing, {
        ...order,
        paymentGateway: retry
          ? existing.paymentGateway
          : (requested ?? existing.paymentGateway),
        paymentMethod,
        customerId: existing.customerId,
      });
    if (existing)
      await this.customers.assertSameEmail(
        merchantId,
        existing.customerId,
        details.email,
      );

    let excluded: PaymentInput['paymentGateway'][] = [];
    if (retry) {
      if (!existing || existing.status !== 'failed')
        throw new ConflictException(
          'Only a confirmed failed payment can switch gateways',
        );
      const history = await this.attempts.getPaymentAttempts(
        merchantId,
        existing.id,
        { page: 1, limit: 100 },
      );
      if (
        !history.data.length ||
        history.data.some((a) => a.status !== 'failed')
      )
        throw new ConflictException(
          'Every previous attempt must have a confirmed failure',
        );
      excluded = history.data.map((a) => a.paymentGateway);
    } else if (previous && !['created', 'pending'].includes(previous.status))
      return previous;
    const {
      gateway: paymentGateway,
      provider,
      adapter: gateway,
    } = await this.routing.select(
      merchantId,
      paymentMethod,
      order.currency,
      retry ? requested : (existing?.paymentGateway ?? requested),
      excluded,
    );
    const customerId =
      existing?.customerId ??
      (await this.customers.resolve(merchantId, details)).id;
    const input = { ...order, paymentGateway, paymentMethod, customerId };
    const payment = existing ?? (await this.payments.initialize(input));
    const result = previous ?? paymentResult(payment, input);
    if (!retry && !['created', 'pending'].includes(payment.status))
      return result;
    if (payment.expiresAt && payment.expiresAt.getTime() <= Date.now())
      throw new ConflictException('Payment expired');
    const latest = await this.attempts.getLatestPaymentAttempt(
      merchantId,
      payment.id,
    );
    if (
      retry &&
      (!latest ||
        latest.status !== 'failed' ||
        latest.paymentGateway !== payment.paymentGateway)
    )
      throw new ConflictException('Payment attempt changed');
    if (latest && !retry) {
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
      attemptNumber: (latest?.attemptNumber ?? 0) + 1,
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
    return {
      ...result,
      paymentGateway,
      status: 'pending',
      checkoutUrl: checkout.checkoutUrl,
    };
  }
}
