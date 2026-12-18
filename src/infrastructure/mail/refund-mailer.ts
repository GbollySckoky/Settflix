import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  mailLabel,
  type MailMessage,
  type TransactionMailJob,
  REFUND_MAIL,
} from './mail.queue.js';
@Injectable()
export class RefundMailer {
  constructor(private readonly prisma: PrismaService) {}
  async messages({
    merchantId,
    id,
    status,
  }: Extract<TransactionMailJob, { kind: typeof REFUND_MAIL }>): Promise<
    MailMessage[]
  > {
    const { Refund, Payment, Customer } = this.prisma.db.orm.public;
    const refund = await Refund.where({ merchantId, id, status })
      .select('amount', 'currency', 'paymentId')
      .first();
    if (!refund) return [];
    const payment = await Payment.where({ merchantId, id: refund.paymentId })
      .select('customerId', 'reference')
      .first();
    if (!payment) throw new Error('Refund payment unavailable');
    const customer = await Customer.where({
      merchantId,
      id: payment.customerId,
    })
      .select('email')
      .first();
    if (!customer) throw new Error('Refund recipient unavailable');
    const processed = status === 'processed';
    return [
      {
        email: customer.email,
        subject: processed
          ? 'Settlix refund processed'
          : 'Settlix refund update',
        text: [
          processed
            ? 'The payment provider has processed your refund.'
            : 'The payment provider could not complete your refund. Please contact the merchant.',
          'Refund amount: ' + refund.currency + ' ' + refund.amount,
          'Payment reference: ' + mailLabel(payment.reference),
          'Refund reference: ' + id,
        ].join('\n'),
      },
    ];
  }
}
