import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { Page, pageBounds, type Pagination } from '../../common/pagination.js';
import type { AuditAction } from '../../modules/audit-log/domain/audit-log.js';
import type { InvitationRole } from '../../modules/merchant/domain/entities/merchant.entity.js';
type Range = { from?: string; to?: string; merchantId?: string };
const ledger = {
  accounts:
    'SELECT id,"merchantId","merchantProviderId",name,code,type,currency,"isActive","createdAt" FROM public."LedgerAccount"',
  journals:
    'SELECT id,"merchantId","paymentId",reference,type,currency,description,"createdAt" FROM public."JournalEntry"',
  entries:
    'SELECT id,"merchantId","journalEntryId","ledgerAccountId",amount::text AS amount,direction,description,"createdAt" FROM public."LedgerEntry"',
};
function range(f: Range) {
  if (f.from && f.to && Date.parse(f.from) > Date.parse(f.to))
    throw new BadRequestException('Invalid date range');
  return [f.merchantId ?? null, f.from ?? null, f.to ?? null];
}
const windowSql =
  '($1::text IS NULL OR "merchantId"=$1) AND ($2::timestamptz IS NULL OR "createdAt">=$2) AND ($3::timestamptz IS NULL OR "createdAt"<=$3)';
@Injectable()
export class DashboardStore {
  readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
  });
  onModuleDestroy() {
    return this.pool.end();
  }
  private async page(sql: string, values: unknown[], filters: Pagination) {
    const bounds = pageBounds(filters);
    const result = await this.pool.query(
      `WITH results AS (${sql}), slice AS (SELECT * FROM results ORDER BY "createdAt" DESC,id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2})
 SELECT (SELECT count(*)::int FROM results) AS total,COALESCE(json_agg(slice),'[]') AS data FROM slice`,
      [...values, bounds.limit, bounds.offset],
    );
    const { data, total } = result.rows[0];
    return new Page(data, total, bounds);
  }
  async detail(
    kind: 'refund' | 'settlement' | 'reconciliation' | 'customer' | 'audit',
    id: string,
  ) {
    const projections = {
      refund:
        'id,"merchantId","paymentId","requestedById",amount::text,currency,reason,gateway,"attemptReference","transactionReference","providerRefundId",status,"createdAt","updatedAt" FROM public."Refund"',
      settlement:
        'id,"merchantId","createdById",reference,gateway,currency,"grossAmount"::text,"feeAmount"::text,"netAmount"::text,status,"receivedAmount"::text,"reportedAt","reportedById","createdAt" FROM public."Settlement"',
      reconciliation:
        'id,"merchantId","paymentId","checkedById",gateway,"attemptReference","paymentStatus","attemptStatus","expectedAmount"::text,"expectedCurrency","gatewayStatus","gatewayAmount"::text,"gatewayCurrency",outcome,reason,"createdAt" FROM public."Reconciliation"',
      customer:
        'id,"merchantId","firstName","lastName",email,phone,"createdAt" FROM public."Customer"',
      audit:
        'id,"merchantId","actorType","actorId",action,"resourceId",previous,current,"createdAt" FROM public."AuditLog"',
    };
    const { rows } = await this.pool.query(
      'SELECT ' + projections[kind] + ' WHERE id=$1',
      [id],
    );
    if (!rows.length) throw new NotFoundException();
    return rows[0];
  }
  customers(f: Range & Pagination) {
    return this.page(
      'SELECT id,"merchantId","firstName","lastName",email,"createdAt" FROM public."Customer" WHERE ' +
        windowSql,
      range(f),
      f,
    );
  }
  unreconciled(f: Range & Pagination) {
    return this.page(
      `SELECT id,"merchantId",reference,status,amount::text,currency,"createdAt" FROM public."Payment" p WHERE ${windowSql} AND p.status='success' AND NOT EXISTS(SELECT 1 FROM public."Reconciliation" r WHERE r."merchantId"=p."merchantId" AND r."paymentId"=p.id)`,
      range(f),
      f,
    );
  }
  async payment(id: string, merchantId?: string) {
    const { rows } = await this.pool.query(
      `SELECT id,"customerId","merchantId",reference,amount::text,currency,status,"paymentGateway","PaymentMethod","paidAt","createdAt","expiresAt" FROM public."Payment" WHERE id=$1 AND ($2::text IS NULL OR "merchantId"=$2)`,
      [id, merchantId ?? null],
    );
    if (!rows.length) throw new NotFoundException('Payment not found');
    return rows[0];
  }
  async attempts(
    f: Range & Pagination & { status?: string; gateway?: string },
    paymentId?: string,
  ) {
    if (paymentId) await this.payment(paymentId, f.merchantId);
    return this.page(
      `SELECT a.id,p."merchantId",a."paymentId",a."attemptNumber",a."paymentGateway",a."paymentMethod",a."providerReference",a.reference,a.status,a."failureCode",a."completedAt",a."createdAt" FROM public."PaymentAttempt" a JOIN public."Payment" p ON p.id=a."paymentId"
 WHERE ($1::text IS NULL OR p."merchantId"=$1) AND ($2::timestamptz IS NULL OR a."createdAt">=$2) AND ($3::timestamptz IS NULL OR a."createdAt"<=$3) AND ($4::text IS NULL OR a."paymentId"=$4) AND ($5::text IS NULL OR a.status=$5) AND ($6::text IS NULL OR a."paymentGateway"=$6)`,
      [...range(f), paymentId ?? null, f.status ?? null, f.gateway ?? null],
      f,
    );
  }
  ledger(type: keyof typeof ledger, f: Range & Pagination) {
    return this.page(ledger[type] + ' WHERE ' + windowSql, range(f), f);
  }
  async metrics(f: Range) {
    const { rows } = await this.pool.query(
      `SELECT currency,count(*)::int AS transactions,count(*) FILTER(WHERE status='success')::int AS successful,count(*) FILTER(WHERE status='failed')::int AS failed,count(*) FILTER(WHERE status IN ('pending','processing','created'))::int AS pending,coalesce(sum(amount) FILTER(WHERE status='success'),0)::text AS "grossVolume",count(DISTINCT "customerId")::int AS customers FROM public."Payment" WHERE ${windowSql} GROUP BY currency ORDER BY currency`,
      range(f),
    );
    return rows;
  }
  async providers(f: Range) {
    const result = await this.pool.query(
      `WITH attempts AS (SELECT a."paymentGateway" gateway,a.status,a."createdAt",p."merchantId" FROM public."PaymentAttempt" a JOIN public."Payment" p ON p.id=a."paymentId")
 SELECT gateway,count(*)::int attempts,count(*) FILTER(WHERE status='success')::int successful,count(*) FILTER(WHERE status IN ('failed','declined'))::int failed,max("createdAt") AS "lastAttemptAt" FROM attempts WHERE ${windowSql} GROUP BY gateway`,
      range(f),
    );
    return ['paystack', 'flutterwave', 'monnify'].map(
      (gateway) =>
        result.rows.find((r) => r.gateway === gateway) ?? {
          gateway,
          attempts: 0,
          successful: 0,
          failed: 0,
          lastAttemptAt: null,
        },
    );
  }
  async setSuspended(id: string, suspended: boolean) {
    const { rows } = await this.pool.query(
      `UPDATE public."User" SET "isSuspended"=$2,"sessionsRevokedAt"=now(),"updatedAt"=now(),"resetHash"=null,"resetExpiresAt"=null WHERE id=$1 AND "isSuspended"<>$2 RETURNING id,"isSuspended"`,
      [id, suspended],
    );
    if (!rows.length)
      throw new ConflictException('Unknown user or unchanged access');
    return rows[0];
  }
  async routing(id: string) {
    return (
      await this.pool.query(
        'SELECT id,provider,priority,"isActive","isVerified" FROM public."MerchantProvider" WHERE "merchantId"=$1 ORDER BY priority,array_position(ARRAY[\'paystack\',\'flutterwave\',\'monnify\'],provider)',
        [id],
      )
    ).rows;
  }
  async mutate(
    actor: string,
    merchantId: string,
    action: AuditAction,
    resourceId: string,
    work: (
      db: PoolClient,
    ) => Promise<{ data: unknown; previous?: string; current?: string }>,
    platform = false,
  ) {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      if (!platform) {
        const role = await db.query(
          `SELECT 1 FROM public."MerchantMember" WHERE "userId"=$1 AND "merchantId"=$2 AND role='OWNER' FOR UPDATE`,
          [actor, merchantId],
        );
        if (!role.rows.length)
          throw new ForbiddenException('Merchant owner required');
      }
      const { data, previous, current } = await work(db);
      await db.query(
        `INSERT INTO public."AuditLog" (id,"merchantId","actorId","actorType",action,"resourceId",previous,current) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          randomUUID(),
          merchantId,
          actor,
          platform ? 'platform_admin' : 'user',
          action,
          resourceId,
          previous,
          current,
        ],
      );
      await db.query('COMMIT');
      return data;
    } catch (e) {
      await db.query('ROLLBACK');
      throw e;
    } finally {
      db.release();
    }
  }
  priority(actor: string, id: string, providerId: string, priority: number) {
    return this.mutate(
      actor,
      id,
      'provider.priority',
      providerId,
      async (db) => {
        const result = await db.query(
          'UPDATE public."MerchantProvider" SET priority=$3,"updatedAt"=now() WHERE "merchantId"=$1 AND id=$2 RETURNING id,provider,priority',
          [id, providerId, priority],
        );
        if (!result.rows.length) throw new NotFoundException();
        return { data: result.rows[0], current: String(priority) };
      },
      true,
    );
  }
  profile(
    actor: string,
    id: string,
    dto: { businessName?: string; country?: string; website?: string },
  ) {
    if (!dto.businessName && !dto.country && !dto.website)
      throw new BadRequestException('No changes');
    return this.mutate(actor, id, 'merchant.profile', id, async (db) => {
      const result = await db.query(
        `UPDATE public."Merchant" SET "businessName"=coalesce($2,"businessName"),country=coalesce($3,country),website=coalesce($4,website),"updatedAt"=now() WHERE id=$1 RETURNING id,"businessName",website,country`,
        [id, dto.businessName?.trim(), dto.country?.trim(), dto.website],
      );
      return { data: result.rows[0] };
    });
  }
  member(actor: string, id: string, memberId: string, role?: InvitationRole) {
    return this.mutate(
      actor,
      id,
      role ? 'member.role' : 'member.removed',
      memberId,
      async (db) => {
        const args = [id, memberId];
        const target = (
          await db.query(
            'SELECT role FROM public."MerchantMember" WHERE "merchantId"=$1 AND id=$2 FOR UPDATE',
            args,
          )
        ).rows[0];
        if (!target) throw new NotFoundException();
        if (target.role === 'OWNER')
          throw new ForbiddenException('Cannot modify an owner');
        const result = role
          ? await db.query(
              'UPDATE public."MerchantMember" SET role=$3,"updatedAt"=now() WHERE "merchantId"=$1 AND id=$2 RETURNING id,role',
              [...args, role],
            )
          : await db.query(
              'DELETE FROM public."MerchantMember" WHERE "merchantId"=$1 AND id=$2 RETURNING id',
              args,
            );
        return { data: result.rows[0], previous: target.role, current: role };
      },
    );
  }
  invitations(id: string, f: Pagination) {
    return this.page(
      `SELECT id,email,"firstName","lastName",role,"expiresAt","createdAt" FROM public."MerchantInvitation" WHERE "merchantId"=$1 AND status='PENDING' AND "expiresAt">now()`,
      [id],
      f,
    );
  }
  revoke(actor: string, id: string, inviteId: string) {
    return this.mutate(
      actor,
      id,
      'invitation.revoked',
      inviteId,
      async (db) => {
        const result = await db.query(
          `UPDATE public."MerchantInvitation" SET status='REVOKED',"updatedAt"=now() WHERE "merchantId"=$1 AND id=$2 AND status='PENDING' AND "expiresAt">now() RETURNING id,status`,
          [id, inviteId],
        );
        if (!result.rows.length)
          throw new NotFoundException('Pending invitation not found');
        return { data: result.rows[0] };
      },
    );
  }
}
