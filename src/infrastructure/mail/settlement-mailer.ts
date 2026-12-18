import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  mailLabel,
  type MailMessage,
  type TransactionMailJob,
  SETTLEMENT_MAIL,
} from './mail.queue.js';
const titles = {
  pending: 'Settlement created',
  reported_received: 'Settlement receipt reported',
  discrepancy: 'Settlement discrepancy detected',
};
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
    const money = (value: string) => batch.currency + ' ' + value;
    const text = [
      titles[status] + '.',
      'Reference: ' + mailLabel(batch.reference),
      'Gross: ' + money(batch.grossAmount),
      'Fees: ' + money(batch.feeAmount),
      'Expected net: ' + money(batch.netAmount),
      batch.receivedAmount === null
        ? 'Receipt has not been reported.'
        : 'Merchant-reported receipt: ' + money(batch.receivedAmount),
      status === 'discrepancy'
        ? 'Please review the difference in your merchant dashboard.'
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    return users.map(({ email }) => ({
      email,
      subject: 'Settlix: ' + titles[status],
      text,
    }));
  }
}
