import { Injectable, BadRequestException } from '@nestjs/common';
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
export class MonnifyAdapter extends GatewayHttp implements PaymentGatewayPort {
  constructor(config: ConfigService) {
    super(config);
  }
  protected keys = [
    'MONNIFY_API_KEY',
    'MONNIFY_SECRET_KEY',
    'MONNIFY_CONTRACT_CODE',
  ];
  protected channels: GatewayHttp['channels'] = {
    card: 'CARD',
    bankTransfer: 'ACCOUNT_TRANSFER',
  };
  override validate(
    method: GatewayOrder['paymentMethod'],
    currency: GatewayOrder['currency'],
  ) {
    if (currency !== 'NGN' && !(currency === 'USD' && method === 'card'))
      throw new BadRequestException('Unsupported Monnify currency');
    super.validate(method, currency);
  }
  private async call(path: string, body?: object) {
    const base =
      this.config.get('MONNIFY_ENV') === 'live'
        ? 'https://api.monnify.com/api/'
        : 'https://sandbox.monnify.com/api/';
    const credentials = Buffer.from(
      this.setting('MONNIFY_API_KEY') +
        ':' +
        this.setting('MONNIFY_SECRET_KEY'),
    ).toString('base64');
    const login = await this.request(
      base + 'v1/auth/login',
      'Basic ' + credentials,
      {},
    );
    if (login.requestSuccessful !== true) invalid();
    const token = field(object(login.responseBody).accessToken);
    const result = await this.request(base + path, 'Bearer ' + token, body);
    if (result.requestSuccessful !== true) invalid();
    return object(result.responseBody);
  }
  async initialize(order: GatewayOrder) {
    const { reference, email, name, amount, currency, paymentMethod } = order;
    const data = await this.call('v1/merchant/transactions/init-transaction', {
      paymentReference: reference,
      customerEmail: email,
      customerName: name,
      amount: Number(amount),
      currencyCode: currency,
      paymentDescription: 'Order ' + reference,
      contractCode: this.setting('MONNIFY_CONTRACT_CODE'),
      paymentMethods: [this.channels[paymentMethod]],
      redirectUrl: this.redirect,
    });
    if (data.paymentReference !== reference) invalid();
    return {
      checkoutUrl: url(data.checkoutUrl),
      providerReference: field(data.transactionReference),
    };
  }
  async verify({
    reference,
    providerReference,
  }: GatewayReference): Promise<Verification> {
    const data = await this.call(
      'v2/transactions/' + encodeURIComponent(field(providerReference)),
    );
    if (
      data.paymentReference !== reference ||
      data.transactionReference !== providerReference
    )
      invalid();
    const status = field(data.paymentStatus);
    if (status !== 'PAID')
      return {
        status: ['FAILED', 'EXPIRED'].includes(status) ? 'failed' : 'pending',
      };
    return {
      status: 'success',
      reference,
      providerReference: field(providerReference),
      minorAmount: minor(data.amountPaid),
      currency: field(data.currencyCode),
    };
  }
}
