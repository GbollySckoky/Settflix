import { Injectable } from '@nestjs/common';
import { mailMoney, renderMail } from './mail-template.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  mailLabel,
  type MailMessage,
  type TransactionMailJob,
  SETTLEMENT_MAIL,
} from './mail.queue.js';
const copy = {
  pending: {
    subject: 'A new settlement has been created',
    label: 'Settlement created',
    title: 'A new settlement is on its way',
    tone: 'brand',
    paragraph: 'A settlement has been created for your merchant account.',
    note: 'When the money arrives, report the amount you received in your merchant dashboard.',
  },
  reported_received: {
    subject: 'Your settlement has been marked as received',
    label: 'Settlement received',
    title: 'Settlement receipt recorded',
    tone: 'success',
    paragraph:
      'The amount reported as received matches the amount expected for this settlement.',
    note: 'If you did not expect this, review the settlement in your merchant dashboard.',
  },
  discrepancy: {
    subject: 'Action needed: settlement amount does not match',
    label: 'Settlement discrepancy',
    title: 'Your settlement needs a review',
    tone: 'warning',
    paragraph:
      'The amount reported as received is different from the amount expected for this settlement.',
    note: 'Please review the difference in your merchant dashboard.',
  },
} as const;
@Injectable()
export class SettlementMailer {
  constructor(private readonly prisma: PrismaService) {}
  async messages({
    merchantId,
    id,
    status,
  }: Extract<TransactionMailJob, { kind: typeof SETTLEMENT_MAIL }>): Promise<
    MailMessage[]
  > {
    const { Settlement, MerchantMember, User } = this.prisma.db.orm.public;
    const batch = await Settlement.where({ merchantId, id, status })
      .select(
        'reference',
        'currency',
        'grossAmount',
        'feeAmount',
        'netAmount',
        'receivedAmount',
      )
      .first();
    if (!batch) return [];
    const owners = await MerchantMember.where({ merchantId, role: 'OWNER' })
      .select('userId')
      .all();
    if (!owners.length) throw new Error('No merchant owner');
    const users = await User.where({ emailVerified: true })
      .where((u) => u.id.in(owners.map((o) => o.userId)))
      .select('email')
      .all();
    if (!users.length) throw new Error('No verified merchant owner');
    const money = (value: string) => mailMoney(batch.currency, value);
    const { paragraph, ...content } = copy[status];
    const message = renderMail({
      ...content,
      preview: paragraph,
      paragraphs: [paragraph],
      details: [
        ['Reference', mailLabel(batch.reference)],
        ['Gross amount', money(batch.grossAmount)],
        ['Fees', money(batch.feeAmount)],
        ['Expected amount', money(batch.netAmount)],
        [
          'Reported as received',
          batch.receivedAmount === null
            ? 'Not reported yet'
            : money(batch.receivedAmount),
        ],
      ],
    });
    return users.map(({ email }) => ({ email, ...message }));
  }
}
