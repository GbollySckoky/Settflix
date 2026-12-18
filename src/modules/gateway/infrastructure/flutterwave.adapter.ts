import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PaymentGatewayPort,
  GatewayOrder,
  GatewayReference,
  Verification,
} from '../domain/payment-gateway.port.js';
import {
  GatewayHttp,
  object,
  invalid,
  url,
  minor,
  field,
} from './gateway-http.js';
@Injectable()
export class FlutterwaveAdapter
  extends GatewayHttp
  implements PaymentGatewayPort
{
  constructor(config: ConfigService) {
    super(config);
  }
  protected keys = ['FLUTTERWAVE_SECRET_KEY'];
  protected channels: GatewayHttp['channels'] = {
    card: 'card',
    bank: 'account',
    bankTransfer: 'banktransfer',
    ussd: 'ussd',
    applePay: 'applepay',
  };
  private async call(path: string, body?: object) {
    const result = await this.request(
      'https://api.flutterwave.com/v3/' + path,
      'Bearer ' + this.setting('FLUTTERWAVE_SECRET_KEY'),
      body,
    );
    if (result.status !== 'success') invalid();
    return object(result.data);
  }
  async initialize(order: GatewayOrder) {
    const { reference, email, name, amount, currency, paymentMethod } = order;
    const data = await this.call('payments', {
      tx_ref: reference,
      customer: { email, name },
      amount,
      currency,
      payment_options: this.channels[paymentMethod],
      redirect_url: this.redirect,
    });
    return { checkoutUrl: url(data.link), providerReference: reference };
  }
  async verify({ reference }: GatewayReference): Promise<Verification> {
    const data = await this.call(
      'transactions/verify_by_reference?tx_ref=' +
        encodeURIComponent(reference),
    );
    if (data.tx_ref !== reference) invalid();
    const status = field(data.status);
    if (status !== 'successful')
      return { status: status === 'failed' ? 'failed' : 'pending' };
    return {
      status: 'success',
      reference,
      providerReference: field(data.flw_ref),
      minorAmount: minor(data.amount),
      currency: field(data.currency),
    };
  }
}
