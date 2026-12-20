import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { hash } from 'bcrypt';
import { isEmail } from 'class-validator';
import { Pool } from 'pg';
import { StaffStore } from '../src/modules/admin/infrastructure/staff-store.js';

/**
 * 
 *| Code | Purpose |
|---|---|
| `async function main()` | Defines the function that performs the operation |
| `main()` | Executes the function |
| `.catch()` | Handles errors |
| `process.exitCode = 1` | Indicates that execution failed |
 */

async function main() {
  const migrated = process.argv[2] === '--initialize-migrated';
  const email = (
    migrated ? process.env.STAFF_EMAIL : process.env.SUPER_ADMIN_EMAIL
  )
    ?.trim()
    .toLowerCase();
  const firstName = process.env.SUPER_ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.SUPER_ADMIN_LAST_NAME?.trim();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !email || !isEmail(email))
    throw new Error(
      'Set DATABASE_URL and ' +
        (migrated ? 'STAFF_EMAIL' : 'SUPER_ADMIN_EMAIL'),
    );
  if (!migrated && (!firstName || !lastName))
    throw new Error('Set SUPER_ADMIN_FIRST_NAME and SUPER_ADMIN_LAST_NAME.');
  const pool = new Pool({ connectionString, max: 1 });
  try {
    if (
      !migrated &&
      (
        await pool.query(
          `SELECT 1 FROM public."PlatformAdmin" WHERE role='SUPER_ADMIN' LIMIT 1`,
        )
      ).rows.length
    ) {
      console.log('A super admin already exists. Nothing changed.');
      return;
    }
    if (!process.stdin.isTTY)
      throw new Error('Run in an interactive terminal.');
    const silent = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const rl = createInterface({
      input: process.stdin,
      output: silent,
      terminal: true,
      historySize: 0,
    });
    let password: string;
    try {
      process.stdout.write('New staff password for ' + email + ' (hidden): ');
      password = await rl.question('');
      process.stdout.write('\nConfirm password: ');
      if (password !== (await rl.question('')))
        throw new Error('Passwords do not match.');
    } finally {
      rl.close();
      process.stdout.write('\n');
    }
    if (
      !password.trim() ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72
    )
      throw new Error('Use at least 12 characters and at most 72 bytes.');
    if (migrated) {
      const ok = await new StaffStore(pool).initializeMigratedPassword(
        email,
        await hash(password, 10),
      );
      if (!ok)
        throw new Error(
          'No active verified staff account awaiting initialization. Nothing changed.',
        );
      console.log('Staff password initialized.');
      return;
    }
    if (!firstName || !lastName) throw new Error('Missing staff name');
    const created = await new StaffStore(pool).bootstrap(
      { email, firstName, lastName },
      await hash(password, 10),
    );
    console.log(
      created
        ? 'Super admin created. Sign in at POST /admin/auth/login.'
        : 'A super admin already exists. Nothing changed.',
    );
  } finally {
    await pool.end();
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Bootstrap failed.');
  process.exitCode = 1;
});
