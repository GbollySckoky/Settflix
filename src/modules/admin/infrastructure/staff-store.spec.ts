import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import type { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import { compare } from 'bcrypt';
import type { MailService } from '../../../infrastructure/mail/mail.service.js';

import { StaffService } from '../application/staff.service.js';
import { StaffStore } from './staff-store.js';

it('bootstraps once and enforces single-use staff onboarding and access controls', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `CREATE TABLE "User" (id text PRIMARY KEY,email text UNIQUE,"firstName" text,"lastName" text,"passwordHash" text,"emailVerified" boolean,"verificationCode" text,"verificationCodeExpiresAt" timestamptz,"updatedAt" timestamptz);`,
    );
    for (const file of ['add-platform-admin', 'add-platform-admin-invitations'])
      await db.exec(readFileSync('scripts/' + file + '.sql', 'utf8'));
    await db.exec(
      'ALTER TABLE "PlatformAdmin" ADD COLUMN "resetHash" text,ADD COLUMN "resetExpiresAt" timestamptz',
    );
    const query = db.query.bind(db);
    const store = new StaffStore({
      query,
      connect: async () => ({ query, release() {} }),
    } as unknown as Pool);

    const sendStaffInvite = vi.fn();
    const service = new StaffService(store, {
      sendStaffInvite,
    } as unknown as MailService);
    const identity = {
      firstName: 'Sam',
      lastName: 'Test',
      email: 'admin@example.com',
    };
    expect(await store.bootstrap(identity, 'hash')).toBe(true);
    expect(
      await store.bootstrap({ ...identity, email: 'other@example.com' }, 'new'),
    ).toBe(false);
    const [root] = (await store.list({})).data;
    expect(root.role).toBe('SUPER_ADMIN');
    expect(root).not.toHaveProperty('passwordHash');
    const actor = root.id;
    await expect(
      service.change(actor, root.id, { isActive: false }),
    ).rejects.toThrow('own access');
    await expect(
      service.change(actor, root.id, { role: 'SUPPORT' }),
    ).rejects.toThrow('own access');
    const invite = async (email = 'support@example.com') => {
      const created = await service.invite(actor, {
        ...identity,
        email,
        role: 'SUPPORT',
      });
      expect(created).not.toHaveProperty('token');
      return {
        token: sendStaffInvite.mock.calls.at(-1)![0].token as string,
        id: created.id,
      };
    };
    const pass = 'long-test-password';
    const first = await invite();
    const next = await invite();
    const pending = await service.pending({});
    expect(pending.pagination.total).toBe(1);
    expect(pending.data[0]).not.toHaveProperty('tokenHash');
    await expect(service.accept(first.token, pass)).rejects.toThrow('Invalid');
    await service.revoke(actor, next.id);
    await expect(service.accept(next.token, pass)).rejects.toThrow('Invalid');
    const expired = await invite();
    await db.exec(
      `UPDATE "PlatformAdminInvitation" SET "expiresAt"=now()-interval '1 hour'`,
    );
    await expect(service.accept(expired.token, pass)).rejects.toThrow(
      'Invalid',
    );
    const valid = await invite();
    await expect(service.accept(valid.token, 'short')).rejects.toThrow(
      '12 characters',
    );
    expect(await service.accept(valid.token, pass)).toEqual({
      role: 'SUPPORT',
    });
    await expect(service.accept(valid.token, pass)).rejects.toThrow('Invalid');
    const member = (await store.list({})).data.find(
      (s) => s.role === 'SUPPORT',
    )!;
    await expect(
      service.change(member.id, root.id, { isActive: false }),
    ).rejects.toThrow('Forbidden');
    expect(
      (await service.change(actor, member.id, { role: 'FINANCE' })).role,
    ).toBe('FINANCE');
    expect(
      (await service.change(actor, member.id, { isActive: false })).isActive,
    ).toBe(false);
    await expect(invite()).rejects.toThrow('already');
    expect(
      (await service.change(actor, member.id, { isActive: true })).isActive,
    ).toBe(true);
    await db.query(
      `INSERT INTO "User" (id,email,"passwordHash","emailVerified") VALUES ('existing','existing@example.com',$1,true)`,
      ['merchant-only'],
    );
    const existing = await invite('existing@example.com');
    await service.accept(existing.token, pass);
    const merchantRows = await db.query('SELECT id,"passwordHash" FROM "User"');
    expect(merchantRows.rows).toEqual([
      { id: 'existing', passwordHash: 'merchant-only' },
    ]);
    const staff = await db.query<{ id: string; passwordHash: string }>(
      `SELECT id,"passwordHash" FROM "PlatformAdmin" WHERE email='existing@example.com'`,
    );
    expect(staff.rows[0].id).not.toBe('existing');
    expect(await compare(pass, staff.rows[0].passwordHash)).toBe(true);
    sendStaffInvite.mockRejectedValueOnce(new Error('mail unavailable'));
    await expect(invite('another@example.com')).rejects.toThrow(
      'mail unavailable',
    );
    await expect(
      service.accept(sendStaffInvite.mock.calls.at(-1)![0].token, pass),
    ).rejects.toThrow('Invalid');
  } finally {
    await db.close();
  }
}, 20000);

it('upgrades the old foreign keys without transferring merchant credentials', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE "User" (id text PRIMARY KEY,email text,"firstName" text,"lastName" text,"emailVerified" boolean,"passwordHash" text);
INSERT INTO "User" VALUES ('u','admin@example.com','A','B',true,'merchant-only');
CREATE TABLE "PlatformAdmin" (id text PRIMARY KEY,"userId" text UNIQUE REFERENCES "User"(id),role text,"isActive" boolean,"updatedAt" timestamptz);
INSERT INTO "PlatformAdmin" VALUES ('a','u','SUPER_ADMIN',true,now());
CREATE TABLE "PlatformAdminInvitation" ("invitedById" text REFERENCES "User"(id),status text);
INSERT INTO "PlatformAdminInvitation" VALUES ('u','PENDING');`);
    await db.exec(readFileSync('scripts/separate-platform-admin.sql', 'utf8'));
    expect(
      (await db.query('SELECT * FROM "PlatformAdminInvitation"')).rows,
    ).toEqual([{ invitedById: 'a', status: 'REVOKED' }]);
    expect(
      (await db.query('SELECT * FROM "PlatformAdmin"')).rows[0],
    ).toMatchObject({ id: 'a', role: 'SUPER_ADMIN', passwordHash: null });
    const store = new StaffStore({
      query: db.query.bind(db),
    } as unknown as Pool);
    expect(
      await store.initializeMigratedPassword('admin@example.com', 'fresh'),
    ).toBe(true);
    expect(
      await store.initializeMigratedPassword('admin@example.com', 'overwrite'),
    ).toBe(false);
    expect(
      (await db.query('SELECT "passwordHash" FROM "User"')).rows[0],
    ).toEqual({ passwordHash: 'merchant-only' });
  } finally {
    await db.close();
  }
}, 20000);
