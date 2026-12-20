import type { Page, Pagination } from '../../../common/pagination.js';
export const statuses = [
  'created',
  'pending',
  'processing',
  'success',
  'failed',
  'cancelled',
  'expired',
  'reversed',
] as const;
export interface Directory extends Pagination {
  search?: string;
}
export interface Records extends Pagination {
  merchantId?: string;
  from?: string;
  to?: string;
}
export interface Transactions extends Records {
  status?: (typeof statuses)[number];
  reference?: string;
}
export type Overview = {
  users: number;
  merchants: number;
  transactions: number;
  successfulPayments: number;
  failedPayments: number;
};
export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  isSuspended: boolean;
  createdAt: Date;
}
export const merchantStatuses = ['ACTIVE', 'SUSPENDED'] as const;
export type MerchantAccountStatus = (typeof merchantStatuses)[number];
export interface MerchantFilters extends Directory {
  status?: MerchantAccountStatus;
}
export interface MemberSummary {
  id: string;
  merchantId: string;
  userId: string;
  role: string;
  createdAt: Date;
}
export interface MerchantSummary {
  status: MerchantAccountStatus;
  id: string;
  businessName: string;
  country: string;
  website: string;
  createdById: string;
  createdAt: Date;
}
export interface PaymentSummary {
  id: string;
  merchantId: string;
  customerId: string;
  reference: string;
  amount: string;
  currency: string;
  status: string;
  paymentGateway: string;
  paidAt: Date | null;
  createdAt: Date;
}
export interface RefundSummary {
  id: string;
  merchantId: string;
  paymentId: string;
  requestedById: string;
  amount: string;
  currency: string;
  gateway: string;
  status: string;
  createdAt: Date;
}
export interface SettlementSummary {
  id: string;
  merchantId: string;
  reference: string;
  gateway: string;
  currency: string;
  grossAmount: string;
  feeAmount: string;
  netAmount: string;
  status: string;
  createdAt: Date;
}
export interface ReconciliationSummary {
  id: string;
  merchantId: string;
  paymentId: string;
  gateway: string;
  paymentStatus: string;
  outcome: string;
  expectedAmount: string;
  expectedCurrency: string;
  gatewayAmount: string | null;
  gatewayCurrency: string | null;
  createdAt: Date;
}
export interface AuditLogSummary {
  id: string;
  merchantId: string;
  action: string;
  actorType: string;
  actorId: string | null;
  resourceId: string;
  previous: string | null;
  current: string | null;
  createdAt: Date;
}
export type PlatformRole = 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'SUPPORT';
export const outcomes = [
  'matched',
  'mismatch',
  'pending',
  'unavailable',
  'missing_attempt',
] as const;
export interface Reconciliations extends Records {
  outcome?: (typeof outcomes)[number];
}
export abstract class AdminRepository {
  abstract staffLogin(email: string): Promise<{
    id: string;
    role: PlatformRole;
    emailVerified: boolean;
    isActive: boolean;
    passwordHash: string | null;
    updatedAt: Date;
  } | null>;
  abstract activeStaff(
    id: string,
  ): Promise<{ role: PlatformRole; email: string; version: number } | null>;
  abstract overview(): Promise<Overview>;
  abstract users(filters: Directory): Promise<Page<UserSummary>>;
  abstract user(id: string): Promise<UserSummary | null>;
  abstract merchantMembers(
    id: string,
    filters: Pagination,
  ): Promise<Page<MemberSummary>>;
  abstract setMerchantStatus(
    id: string,
    status: MerchantAccountStatus,
    actorId: string,
  ): Promise<MerchantSummary>;
  abstract merchants(filters: MerchantFilters): Promise<Page<MerchantSummary>>;
  abstract merchant(id: string): Promise<MerchantSummary | null>;
  abstract transactions(filters: Transactions): Promise<Page<PaymentSummary>>;
  abstract refunds(filters: Records): Promise<Page<RefundSummary>>;
  abstract settlements(filters: Records): Promise<Page<SettlementSummary>>;
  abstract reconciliations(
    filters: Reconciliations,
  ): Promise<Page<ReconciliationSummary>>;
  abstract auditLogs(filters: Records): Promise<Page<AuditLogSummary>>;
}
