import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../common/pagination.js';
import type { PlatformRole } from '../domain/admin.repository.js';

type Identity = { email: string; firstName: string; lastName: string };
type Invitation = Identity & { role: PlatformRole };
type Staff = {
  id: string;
  role: PlatformRole;
  isActive: boolean;
  createdAt: Date;
};
type Change = { role: PlatformRole } | { isActive: boolean };
const invalid = () => new BadRequestException('Invalid or expired invitation');

// Serialize rare staff writes so two super admins cannot simultaneously disable each other.
export class StaffStore {
  constructor(private readonly pool: Pool) {}
  onModuleDestroy() {
    return this.pool.end();
  }
  private async write<T>(work: (db: PoolClient) => Promise<T>) {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      await db.query(
        'LOCK TABLE public."PlatformAdmin" IN SHARE ROW EXCLUSIVE MODE',
      );
      const result = await work(db);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException('Account already exists');
      throw error;
    } finally {
      db.release();
    }
  }
  private async authorize(db: PoolClient, adminId: string) {
    const { rows } = await db.query(
      `SELECT 1 FROM public."PlatformAdmin" WHERE id=$1 AND "emailVerified" AND "isActive" AND role='SUPER_ADMIN' AND "passwordHash" IS NOT NULL`,
      [adminId],
    );
    if (!rows.length) throw new ForbiddenException();
  }
  private async add(
    db: PoolClient,
    input: Identity,
    passwordHash: string,
    role: PlatformRole,
  ) {
    await db.query(
      `INSERT INTO public."PlatformAdmin" (id,email,"firstName","lastName","passwordHash","emailVerified",role,"updatedAt")
 VALUES ($1,$2,$3,$4,$5,true,$6,now())`,
      [
        randomUUID(),
        input.email,
        input.firstName,
        input.lastName,
        passwordHash,
        role,
      ],
    );
  }
  async initializeMigratedPassword(email: string, passwordHash: string) {
    const result = await this.pool.query(
      `UPDATE public."PlatformAdmin" SET "passwordHash"=$2,"updatedAt"=clock_timestamp() WHERE email=$1 AND "passwordHash" IS NULL AND "emailVerified" AND "isActive" RETURNING id`,
      [email, passwordHash],
    );
    return result.rows.length === 1;
  }
  bootstrap(input: Identity, passwordHash: string) {
    return this.write(async (db) => {
      if (
        (
          await db.query(
            `SELECT 1 FROM public."PlatformAdmin" WHERE role='SUPER_ADMIN' LIMIT 1`,
          )
        ).rows.length
      )
        return false;
      await this.add(db, input, passwordHash, 'SUPER_ADMIN');
      return true;
    });
  }
  invite(actor: string, input: Invitation, hash: string) {
    return this.write(async (db) => {
      await this.authorize(db, actor);
      const existing = await db.query(
        `SELECT 1 FROM public."PlatformAdmin" WHERE email=$1`,
        [input.email],
      );
      if (existing.rows.length)
        throw new ConflictException('Account already on staff');
      await db.query(
        `UPDATE public."PlatformAdminInvitation" SET status='REVOKED' WHERE email=$1 AND status='PENDING'`,
        [input.email],
      );
      const { rows } = await db.query<{ id: string; expiresAt: Date }>(
        `INSERT INTO public."PlatformAdminInvitation" (id,"invitedById",email,"firstName","lastName",role,"tokenHash","expiresAt")
 VALUES ($1,$2,$3,$4,$5,$6,$7,now()+interval '24 hours') RETURNING id,"expiresAt"`,
        [
          randomUUID(),
          actor,
          input.email,
          input.firstName,
          input.lastName,
          input.role,
          hash,
        ],
      );
      return rows[0];
    });
  }
  async revoke(id: string, actor?: string) {
    return this.write(async (db) => {
      if (actor) await this.authorize(db, actor);
      const { rows } = await db.query(
        `UPDATE public."PlatformAdminInvitation" SET status='REVOKED' WHERE id=$1 AND status='PENDING' RETURNING id`,
        [id],
      );
      if (actor && !rows.length)
        throw new NotFoundException('Pending invitation not found');
      return { id };
    });
  }
  async lookup(hash: string) {
    const { rows } = await this.pool.query(
      `SELECT 1 FROM public."PlatformAdminInvitation" WHERE "tokenHash"=$1 AND status='PENDING' AND "expiresAt">now()`,
      [hash],
    );
    if (!rows.length) throw invalid();
  }
  accept(hash: string, passwordHash: string) {
    return this.write(async (db) => {
      const { rows } = await db.query<Invitation & { invitedById: string }>(
        `UPDATE public."PlatformAdminInvitation" SET status='ACCEPTED',"acceptedAt"=now()
 WHERE "tokenHash"=$1 AND status='PENDING' AND "expiresAt">clock_timestamp() RETURNING email,"firstName","lastName",role,"invitedById"`,
        [hash],
      );
      const invite = rows[0];
      if (!invite) throw invalid();
      await this.authorize(db, invite.invitedById);
      await this.add(db, invite, passwordHash, invite.role);
      return { role: invite.role };
    });
  }
  async pending(filters: Pagination) {
    const bounds = pageBounds(filters);
    const result = await this.pool.query(
      `WITH pending AS (SELECT id,"invitedById",email,"firstName","lastName",role,"expiresAt","createdAt" FROM public."PlatformAdminInvitation" WHERE status='PENDING' AND "expiresAt">now()), slice AS (SELECT * FROM pending ORDER BY "createdAt" DESC,id DESC LIMIT $1 OFFSET $2)
SELECT (SELECT count(*)::int FROM pending) total,coalesce(json_agg(slice),'[]') AS data FROM slice`,
      [bounds.limit, bounds.offset],
    );
    const { data, total } = result.rows[0];
    return new Page(data, total, bounds);
  }
  async list(filters: Pagination) {
    const bounds = pageBounds(filters);
    const { rows } = await this.pool.query<Staff & Identity>(
      `SELECT id,role,"isActive","createdAt",email,"firstName","lastName" FROM public."PlatformAdmin" a ORDER BY a."createdAt" DESC,a.id DESC LIMIT $1 OFFSET $2`,
      [bounds.limit, bounds.offset],
    );
    const count = await this.pool.query(
      'SELECT count(*)::int AS total FROM public."PlatformAdmin"',
    );
    return new Page(rows, count.rows[0].total, bounds);
  }
  change(actor: string, id: string, change: Change) {
    return this.write(async (db) => {
      await this.authorize(db, actor);
      const target = (
        await db.query<Staff>(
          'SELECT id,role,"isActive" FROM public."PlatformAdmin" WHERE id=$1',
          [id],
        )
      ).rows[0];
      if (!target) throw new NotFoundException('Staff member not found');
      if (target.id === actor)
        throw new ForbiddenException('Cannot change your own access');
      const role = 'role' in change ? change.role : target.role;
      const active = 'isActive' in change ? change.isActive : target.isActive;
      if (!active || role !== 'SUPER_ADMIN')
        await db.query(
          `UPDATE public."PlatformAdminInvitation" SET status='REVOKED' WHERE "invitedById"=$1 AND status='PENDING'`,
          [target.id],
        );
      const result = await db.query<Staff>(
        `UPDATE public."PlatformAdmin" SET role=$2,"isActive"=$3,"resetHash"=null,"resetExpiresAt"=null,"updatedAt"=clock_timestamp() WHERE id=$1 RETURNING id,role,"isActive","createdAt"`,
        [id, role, active],
      );
      return result.rows[0];
    });
  }
}
