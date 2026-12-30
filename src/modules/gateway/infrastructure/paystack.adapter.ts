import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  RefundRequest,
  PaymentGatewayPort,
  GatewayOrder,
  GatewayReference,
  Verification,
} from '../domain/payment-gateway.port.js';
import {
  refundResult,
  GatewayHttp,
  object,
  invalid,
  url,
  minor,
  field,
} from './gateway-http.js';
@Injectable()
export class PaystackAdapter extends GatewayHttp implements PaymentGatewayPort {
  constructor(config: ConfigService) {
    super(config);
  }
  protected keys = ['PAYSTACK_SECRET_KEY'];
  protected channels: GatewayHttp['channels'] = {
    card: 'card',
    bank: 'bank',
    bankTransfer: 'bank_transfer',
    ussd: 'ussd',
    applePay: 'apple_pay',
    mobileMoney: 'mobile_money',
  };
  private async call(path: string, body?: object, resource = 'transaction') {
    const result = await this.request(
      'https://api.paystack.co/' + resource + path,
      'Bearer ' + this.setting('PAYSTACK_SECRET_KEY'),
      body,
    );
    if (result.status !== true) {
      this.logRejectedProviderResponse(
        'paystack',
        resource + path,
        result,
      );
      invalid();
    }
    return object(result.data);
  }
  async verifyCredentials() {
    const result = await this.request(
      'https://api.paystack.co/transaction?perPage=1&page=1',
      'Bearer ' + this.setting('PAYSTACK_SECRET_KEY'),
    );
    if (result.status !== true || !Array.isArray(result.data)) invalid();
  }
  async initialize(order: GatewayOrder) {
    const { reference, email, amount, currency, paymentMethod } = order;
    const data = await this.call('/initialize', {
      reference,
      email,
      amount: minor(amount),
      currency,
      channels: [this.channels[paymentMethod]],
      callback_url: this.redirect,
    });
    const referenceMatches = data.reference === reference;
    const hasSecureAuthorizationUrl =
      typeof data.authorization_url === 'string' &&
      URL.canParse(data.authorization_url) &&
      new URL(data.authorization_url).protocol === 'https:';
    if (!referenceMatches || !hasSecureAuthorizationUrl) {
      this.logRejectedProviderResponse('paystack', 'transaction/initialize', {
        status: 'accepted',
        message: 'Paystack initialization response failed validation',
        data,
      }, {
        referenceMatches,
        hasSecureAuthorizationUrl,
      });
      invalid();
    }
    return {
      checkoutUrl: url(data.authorization_url),
      providerReference: reference,
    };
  }
  async verify({ reference }: GatewayReference): Promise<Verification> {
    const data = await this.call('/verify/' + encodeURIComponent(reference));
    if (data.reference !== reference) invalid();
    const status = field(data.status);
    if (status !== 'success')
      return { status: status === 'failed' ? 'failed' : 'pending' };
    if (!Number.isSafeInteger(data.amount)) invalid();
    return {
      status: 'success',
      reference,
      providerReference: reference,
      minorAmount: data.amount as number,
      currency: field(data.currency),
    };
  }

  validateRefund() {
    this.setting('PAYSTACK_SECRET_KEY');
  }
  private parseRefund(input: RefundRequest, data: Record<string, unknown>) {
    if (data.amount !== minor(input.amount) || data.currency !== input.currency)
      invalid();
    if (
      typeof data.transaction === 'object' &&
      object(data.transaction).reference !== input.attemptReference
    )
      invalid();
    return refundResult(data.id, data.status, ['processed'], ['failed']);
  }
  async refund(input: RefundRequest) {
    const data = await this.call(
      '',
      {
        transaction: input.attemptReference,
        amount: minor(input.amount),
        reference: input.id,
        merchant_note: input.reason,
      },
      'refund',
    );
    return this.parseRefund(input, data);
  }
  async refundStatus(input: RefundRequest, id: string) {
    return this.parseRefund(
      input,
      await this.call('/' + encodeURIComponent(id), undefined, 'refund'),
    );
  }
}
