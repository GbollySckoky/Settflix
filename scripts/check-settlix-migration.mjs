import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const read = (file) =>
  readFileSync(new URL('../' + file, import.meta.url), 'utf8');
async function apply(name) {
  const ops = JSON.parse(read('migrations/app/' + name + '/ops.json'));
  await db.transaction(async (tx) => {
    for (const op of ops)
      for (const step of op.execute) {
        await tx.query(step.sql, step.params ?? []);
      }
  });
}
try {
  await apply('20261210T1341_user');
  await db.exec(read('scripts/add-platform-admin.sql'));
  await db.exec(read('scripts/add-platform-admin-invitations.sql'));
  await db.exec(`INSERT INTO "PlatformAdmin"(id,email,"firstName","lastName",role,"passwordHash","updatedAt") VALUES ('staff','staff@example.com','Sample','Account','SUPER_ADMIN','fixture',now());
INSERT INTO "User"(name,email,"updatedAt") VALUES ('Keep me','legacy@example.com',now())`);
  const next = () => apply('20261224T1748_settlix_schema');
  await assert.rejects(next, /Legacy Post or User/);
  assert.equal(
    (await db.query('SELECT name FROM "User"')).rows[0].name,
    'Keep me',
  );
  await db.exec('DELETE FROM "User"');
  await next();
  assert.deepEqual(
    (await db.query('SELECT id,"passwordHash",role FROM "PlatformAdmin"')).rows,
    [{ id: 'staff', passwordHash: 'fixture', role: 'SUPER_ADMIN' }],
  );
  const schema = read('src/infrastructure/prisma/contract.prisma');
  const tables = Array.from(schema.matchAll(/^model (\w+) /gm), (m) => m[1]);
  for (const name of tables)
    await db.query('SELECT * FROM public."' + name + '" LIMIT 0');
  await assert.rejects(db.query('DELETE FROM "AuditLog"'), /append-only/);
  console.log(
    'Validated',
    tables.length,
    'tables, staff preservation, legacy guard and audit trigger',
  );
} finally {
  await db.close();
}
