import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { it, expect, vi } from 'vitest';
import { DashboardStore } from './dashboard-store.js';
import { PasswordRecovery } from '../../modules/auth/application/password-recovery.js';
import { SessionAccess } from '../../modules/auth/application/session-access.js';
import type { PrismaService } from './prisma.service.js';
import type { MailService } from '../mail/mail.service.js';

it('isolates team changes, checkout reports, access suspension and password resets', async () => {
  const db = new PGlite();
  const store = new DashboardStore();
  const query = db.query.bind(db);
  const deliverMessage = vi.fn();
  const resetToken = (call: number): string =>
    deliverMessage.mock.calls[call][0].text.match(/^[a-f0-9]{64}$/m)[0];
  const reset = new PasswordRecovery(store, {
    deliverMessage,
  } as unknown as MailService);
  try {
    Object.defineProperty(store, 'pool', {
      value: { query, connect: async () => ({ query, release() {} }) },
    });
    await db.exec(`
CREATE TABLE "User"(id text PRIMARY KEY,email text,"emailVerified" boolean,"passwordHash" text,"updatedAt" timestamptz);
CREATE TABLE "PlatformAdmin"(id text PRIMARY KEY,email text,"emailVerified" boolean,"passwordHash" text,"isActive" boolean,"updatedAt" timestamptz);
CREATE TABLE "MerchantProvider"(id text PRIMARY KEY,"merchantId" text,provider text,"isActive" boolean,"isVerified" boolean,"updatedAt" timestamptz);
CREATE TABLE "Merchant"(id text PRIMARY KEY,country text,"businessName" text,website text,"updatedAt" timestamptz);
CREATE TABLE "MerchantMember"(id text PRIMARY KEY,"userId" text,"merchantId" text,role text,"updatedAt" timestamptz);
CREATE TABLE "MerchantInvitation"(id text PRIMARY KEY,email text,"firstName" text,"lastName" text,"merchantId" text,role text,status text,"expiresAt" timestamptz,"createdAt" timestamptz,"updatedAt" timestamptz);
CREATE TABLE "Payment"(id text PRIMARY KEY,"merchantId" text,"customerId" text,currency text,amount numeric(10,2),status text,reference text,"paymentGateway" text,"PaymentMethod" text,"paidAt" timestamptz,"expiresAt" timestamptz,"createdAt" timestamptz DEFAULT now());
CREATE TABLE "PaymentAttempt"(id text PRIMARY KEY,"paymentId" text,"paymentGateway" text,status text,"attemptNumber" integer,"paymentMethod" text,"providerReference" text,reference text,"failureCode" text,"completedAt" timestamptz,"createdAt" timestamptz DEFAULT now());
CREATE TABLE "Reconciliation"(id text PRIMARY KEY,"merchantId" text,"paymentId" text);
INSERT INTO "Merchant" (id) VALUES ('m'),('other');
INSERT INTO "MerchantMember" VALUES ('owner','u','m','OWNER'),('viewer','v','m','VIEWER'),('foreign','v','other','ADMIN');
INSERT INTO "MerchantInvitation" (id,"merchantId",status,"expiresAt") VALUES ('invite','m','PENDING',now()+interval '1 day');
INSERT INTO "MerchantProvider" VALUES ('g','m','paystack',true,true);
INSERT INTO "Payment" VALUES ('p','m','c','NGN',100.50,'success'),('q','other','d','NGN',40,'success'),('r','m','c','USD',3,'failed');
INSERT INTO "PaymentAttempt" VALUES ('a','p','paystack','success'),('b','q','paystack','failed');
INSERT INTO "User" VALUES ('u','staff@example.com',true,'merchant');
INSERT INTO "PlatformAdmin" VALUES ('s','staff@example.com',true,'staff',true);
`);
    for (const file of ['dashboard-access', 'add-audit-log'])
      await db.exec(readFileSync('scripts/' + file + '.sql', 'utf8'));
    await expect(store.profile('v', 'm', { country: 'NG' })).rejects.toThrow(
      'owner',
    );
    await store.profile('u', 'm', { country: 'NG' });
    await expect(store.member('u', 'm', 'foreign')).rejects.toThrow();
    await expect(store.member('u', 'm', 'owner', 'ADMIN')).rejects.toThrow();
    await store.member('u', 'm', 'viewer', 'ADMIN');
    await store.member('u', 'm', 'viewer');
    expect((await store.invitations('m', {})).pagination.total).toBe(1);
    await store.revoke('u', 'm', 'invite');
    expect((await store.invitations('m', {})).pagination.total).toBe(0);
    await store.priority('s', 'm', 'g', 3);
    expect((await store.routing('m'))[0].priority).toBe(3);
    expect((await query('SELECT id FROM "AuditLog"')).rows).toHaveLength(5);
    expect(await store.metrics({ merchantId: 'm' })).toMatchObject([
      { currency: 'NGN', grossVolume: '100.50' },
      { currency: 'USD', grossVolume: '0' },
    ]);
    expect((await store.attempts({ merchantId: 'm' }, 'p')).data).toMatchObject(
      [{ id: 'a' }],
    );
    await expect(store.attempts({ merchantId: 'm' }, 'q')).rejects.toThrow(
      'Payment not found',
    );
    expect((await store.providers({ merchantId: 'm' }))[0]).toMatchObject({
      attempts: 1,
      successful: 1,
    });
    expect(
      (await store.unreconciled({ merchantId: 'm' })).pagination.total,
    ).toBe(1);
    const email = 'staff@example.com';
    await reset.request('merchant', email);
    const token = resetToken(0);
    await expect(
      reset.reset('staff', token, 'a new password'),
    ).rejects.toThrow();
    await reset.reset('merchant', token, 'a new password');
    await expect(
      reset.reset('merchant', token, 'a new password'),
    ).rejects.toThrow();
    expect(
      (await query('SELECT "passwordHash" FROM "PlatformAdmin"')).rows[0],
    ).toEqual({ passwordHash: 'staff' });
    await reset.request('staff', email);
    await reset.reset('staff', resetToken(1), 'staff password');
    const user = {
      whereUnique: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      first: async () => (await query('SELECT * FROM "User"')).rows[0],
    };
    const sessions = new SessionAccess({
      db: { orm: { public: { User: user } } },
    } as unknown as PrismaService);
    await store.setSuspended('u', true);
    expect(await sessions.valid('u', Date.now() + 1000)).toBe(false);
    await store.setSuspended('u', false);
    expect(await sessions.valid('u', 1)).toBe(false);
    expect(await sessions.valid('u', Date.now() + 1000)).toBe(true);
  } finally {
    await db.close();
  }
}, 20000);
