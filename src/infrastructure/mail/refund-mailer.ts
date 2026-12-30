import { Injectable } from '@nestjs/common';
import { mailMoney, renderMail } from './mail-template.js';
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
    const { Refund, Payment, Customer, Merchant } = this.prisma.db.orm.public;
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
    const merchant = await Merchant.where({ id: merchantId })
      .select('businessName')
      .first();
    if (!merchant) throw new Error('Refund merchant unavailable');
    const merchantName = mailLabel(merchant.businessName);
    return [
      {
        email: customer.email,
        ...renderMail({
          ...(status === 'processed'
            ? {
                subject: `Your refund from ${merchantName} has been processed`,
                preview: 'Your refund is on its way back to you.',
                label: 'Refund processed',
                title: 'Your refund is on its way',
                tone: 'success' as const,
                paragraphs: [
                  `The payment provider has processed your refund from ${merchantName}. Depending on your bank, it may take a few days to reach your account.`,
                ],
                note: `Questions about this refund? Contact ${merchantName} and quote the refund reference above.`,
              }
            : {
                subject: `Your refund from ${merchantName} could not be completed`,
                preview: 'Please contact the merchant about your refund.',
                label: 'Refund not completed',
                title: 'We could not complete your refund',
                tone: 'error' as const,
                paragraphs: [
                  `The payment provider could not complete your refund from ${merchantName}.`,
                ],
                note: `Please contact ${merchantName} to arrange your refund, and quote the refund reference above.`,
              }),
          amount: mailMoney(refund.currency, refund.amount),
          details: [
            ['Merchant', merchantName],
            ['Payment reference', mailLabel(payment.reference)],
            ['Refund reference', id],
          ],
        }),
      },
    ];
  }
}
