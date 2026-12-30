import { Injectable } from '@nestjs/common';
import { mailDate, mailMoney, mailName, renderMail } from './mail-template.js';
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
    const merchantName = mailLabel(merchant.businessName);
    const details: [string, string][] = [
      ['Merchant', merchantName],
      ['Reference', mailLabel(payment.reference)],
      ['Payment provider', mailName(attempt.paymentGateway)],
    ];
    if (date) details.push(['Date', mailDate(date)]);
    return [
      {
        email: customer.email,
        ...renderMail({
          ...(success
            ? {
                subject: 'Your payment receipt from ' + merchantName,
                preview: 'Your payment was successful. Here is your receipt.',
                label: 'Payment successful',
                title: 'Thank you for your payment',
                tone: 'success' as const,
                paragraphs: [
                  `Your payment to ${merchantName} was successful. Keep this email as your receipt.`,
                ],
                note: `Questions about your order? Contact ${merchantName} and quote the reference above.`,
              }
            : {
                subject: `Your payment to ${merchantName} failed`,
                preview: 'Check your checkout status before you try again.',
                label: 'Payment failed',
                title: 'Your payment did not go through',
                tone: 'error' as const,
                paragraphs: [
                  `We could not complete your payment to ${merchantName}. Check the status on your checkout page before you try again.`,
                ],
                note: `If money has left your account, do not pay again. Contact ${merchantName} and quote the reference above.`,
              }),
          amount: mailMoney(payment.currency, payment.amount),
          details,
        }),
      },
    ];
  }
}
