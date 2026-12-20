import type { Page, Pagination } from '../../../common/pagination.js';

export const actions = [
  'merchant.created',
  'merchant.profile',
  'member.role',
  'member.removed',
  'invitation.revoked',
  'provider.priority',
  'merchant.suspended',
  'merchant.reactivated',
  'invitation.created',
  'invitation.accepted',
  'provider.connected',
  'provider.activation',
  'provider.verification',
  'ledger.account_created',
  'payment.created',
  'payment.attempt_created',
  'payment.status',
  'refund.requested',
  'refund.status',
  'reconciliation.checked',
  'settlement.created',
  'settlement.receipt',
] as const;
export type AuditAction = (typeof actions)[number];
export interface AuditEntry {
  id: string;
  merchantId: string;
  actorType: string;
  actorId: string | null;
  action: string;
  resourceId: string;
  previous: string | null;
  current: string | null;
  createdAt: Date;
}
export interface AuditFilters extends Pagination {
  action?: AuditAction;
  actorId?: string;
  resourceId?: string;
  from?: string;
  to?: string;
}
export abstract class AuditLogRepository {
  abstract list(
    merchantId: string,
    filters: AuditFilters,
  ): Promise<Page<AuditEntry>>;
  abstract get(merchantId: string, id: string): Promise<AuditEntry | null>;
}
