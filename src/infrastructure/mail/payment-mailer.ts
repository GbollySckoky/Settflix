import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  mailLabel,
  type MailMessage,
  type TransactionMailJob,
  PAYMENT_MAIL,
} from './mail.queue.js';

@Injectable()
export class PaymentMailer {
  constructor(private readonly prisma: PrismaService) {}
  async messages({
    merchantId,
    id,
    status,
  }: Extract<TransactionMailJob, { kind: typeof PAYMENT_MAIL }>): Promise<
    MailMessage[]
  > {
    const { Payment, PaymentAttempt, Merchant, Customer } =
      this.prisma.db.orm.public;
    const attempt = await PaymentAttempt.where({ id, status })
      .select('paymentId', 'paymentGateway', 'completedAt')
      .first();
    if (!attempt) return [];
    const payment = await Payment.where({
      merchantId,
      id: attempt.paymentId,
      status,
    })
      .select('customerId', 'amount', 'currency', 'reference', 'paidAt')
      .first();
    if (!payment) return [];
    const customer = await Customer.where({
      id: payment.customerId,
      merchantId,
    })
      .select('email')
      .first();
    const merchant = await Merchant.where({ id: merchantId })
      .select('businessName')
      .first();
    if (!customer || !merchant)
      throw new Error('Payment recipient unavailable');
    const success = status === 'success';
    const date = payment.paidAt ?? attempt.completedAt;
    return [
      {
        email: customer.email,
        subject: success
          ? 'Settlix payment receipt'
          : 'Settlix payment attempt failed',
        text: [
          success
            ? 'Your payment was successful.'
            : 'This payment attempt failed. Check your checkout status before retrying.',
          'Merchant: ' + mailLabel(merchant.businessName),
          'Amount: ' + payment.currency + ' ' + payment.amount,
          'Reference: ' + mailLabel(payment.reference),
          'Gateway: ' + attempt.paymentGateway,
          date ? 'Date: ' + date.toISOString() : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ];
  }
}
