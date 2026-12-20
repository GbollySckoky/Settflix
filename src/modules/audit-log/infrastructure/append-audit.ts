import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { AuditAction } from '../domain/audit-log.js';
type Transaction = Parameters<
  Parameters<PrismaService['db']['transaction']>[0]
>[0];
type Actor =
  | { actorType: 'user' | 'platform_admin'; actorId: string }
  | { actorType: 'guest' | 'gateway' | 'system'; actorId?: never };
type Event = Actor & {
  merchantId: string;
  action: AuditAction;
  resourceId: string;
  previous?: string;
  current?: string;
};

// Only persist explicit identifiers and state labels, never request bodies or provider payloads.
export async function appendAudit(tx: Transaction, event: Event) {
  const {
    merchantId,
    actorType,
    actorId,
    action,
    resourceId,
    previous,
    current,
  } = event;
  await tx.orm.public.AuditLog.create({
    merchantId,
    actorType,
    actorId: actorId ?? null,
    action,
    resourceId,
    previous: previous ?? null,
    current: current ?? null,
  });
}
