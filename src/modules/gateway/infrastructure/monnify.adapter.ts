import { Injectable, BadRequestException } from '@nestjs/common';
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
    const base = this.baseUrl;
    const token = await this.authenticate();
    const result = await this.request(base + path, 'Bearer ' + token, body);
    if (result.requestSuccessful !== true) invalid();
    return object(result.responseBody);
  }
  private get baseUrl() {
    return this.config.get('MONNIFY_ENV') === 'live'
      ? 'https://api.monnify.com/api/'
      : 'https://sandbox.monnify.com/api/';
  }
  private async authenticate() {
    const credentials = Buffer.from(
      this.setting('MONNIFY_API_KEY') +
        ':' +
        this.setting('MONNIFY_SECRET_KEY'),
    ).toString('base64');
    const login = await this.request(
      this.baseUrl + 'v1/auth/login',
      'Basic ' + credentials,
      {},
    );
    if (login.requestSuccessful !== true) invalid();
    return field(object(login.responseBody).accessToken);
  }
  async verifyCredentials() {
    this.setting('MONNIFY_CONTRACT_CODE');
    await this.authenticate();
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

  validateRefund(amount: string, _total: string, currency: string) {
    for (const key of this.keys) this.setting(key);
    if (currency !== 'NGN' || minor(amount) < 10000)
      throw new BadRequestException('Monnify refunds require at least NGN 100');
  }
  private parseRefund(input: RefundRequest, data: Record<string, unknown>) {
    if (
      data.refundReference !== input.id ||
      data.transactionReference !== input.transactionReference ||
      minor(data.refundAmount) !== minor(input.amount)
    )
      invalid();
    return refundResult(input.id, data.refundStatus, ['completed'], ['failed']);
  }
  async refund(input: RefundRequest) {
    const data = await this.call('v1/refunds/initiate-refund', {
      transactionReference: field(input.transactionReference),
      refundReference: input.id,
      refundAmount: Number(input.amount),
      refundReason: input.reason,
      customerNote: 'Settlix refund',
    });
    return this.parseRefund(input, data);
  }
  async refundStatus(input: RefundRequest, id: string) {
    return this.parseRefund(
      input,
      await this.call('v1/refunds/' + encodeURIComponent(id)),
    );
  }
}
