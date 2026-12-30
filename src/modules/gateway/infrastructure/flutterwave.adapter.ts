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
    if (path.startsWith('refunds/') && result.amount_refunded !== undefined)
      return result;
    if (result.status !== 'success') {
      this.logRejectedProviderResponse('flutterwave', path, result);
      invalid();
    }
    return object(result.data);
  }
  async verifyCredentials() {
    const result = await this.request(
      'https://api.flutterwave.com/v3/balances',
      'Bearer ' + this.setting('FLUTTERWAVE_SECRET_KEY'),
    );
    if (result.status !== 'success' || !Array.isArray(result.data)) invalid();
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

  validateRefund(amount: string, total: string) {
    this.setting('FLUTTERWAVE_SECRET_KEY');
    if (
      minor(amount) !== minor(total) &&
      this.config.get('FLUTTERWAVE_PARTIAL_REFUNDS') !== 'true'
    )
      throw new BadRequestException(
        'Partial refunds must be enabled on Flutterwave first',
      );
  }
  private parseRefund(input: RefundRequest, data: Record<string, unknown>) {
    if (
      minor(data.amount_refunded) !== minor(input.amount) ||
      (data.currency !== undefined && data.currency !== input.currency) ||
      data.flw_ref !== input.transactionReference
    )
      invalid();
    return refundResult(
      data.id,
      data.status,
      [
        'completed-bank-transfer',
        'completed-momo',
        'completed-mpgs',
        'completedmpgs',
        'completed-preauth',
      ],
      ['failed'],
    );
  }
  async refund(input: RefundRequest) {
    const tx = await this.call(
      'transactions/verify_by_reference?tx_ref=' +
        encodeURIComponent(input.attemptReference),
    );
    if (
      tx.tx_ref !== input.attemptReference ||
      tx.status !== 'successful' ||
      tx.currency !== input.currency ||
      tx.flw_ref !== input.transactionReference ||
      !Number.isSafeInteger(tx.id) ||
      minor(tx.amount) < minor(input.amount)
    )
      invalid();
    const data = await this.call('transactions/' + String(tx.id) + '/refund', {
      amount: Number(input.amount),
      comments: input.id,
    });
    return this.parseRefund(input, data);
  }
  async refundStatus(input: RefundRequest, id: string) {
    return this.parseRefund(
      input,
      await this.call('refunds/' + encodeURIComponent(id)),
    );
  }
}
