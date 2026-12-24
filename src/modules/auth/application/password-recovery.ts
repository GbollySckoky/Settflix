import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { hash } from 'bcrypt';
import { DashboardStore } from '../../../infrastructure/database/dashboard-store.js';
import { MailService } from '../../../infrastructure/mail/mail.service.js';
type App = 'merchant' | 'staff';
const config = {
  merchant: {
    table: 'public."User"',
    allowed: 'NOT "isSuspended"',
    invalidate: ',"sessionsRevokedAt"=now()',
  },
  staff: {
    table: 'public."PlatformAdmin"',
    allowed: '"isActive" AND "passwordHash" IS NOT NULL',
    invalidate: '',
  },
};
function digest(app: App, token: string) {
  return createHash('sha256')
    .update(app + ':' + token)
    .digest('hex');
}
@Injectable()
export class PasswordRecovery {
  constructor(
    private readonly store: DashboardStore,
    private readonly mail: MailService,
  ) {}
  async request(app: App, address: string) {
    const email = address.toLowerCase();
    const token = randomBytes(32).toString('hex');
    const key = digest(app, token);
    const { table, allowed } = config[app];
    const issued = await this.store.pool.query(
      `UPDATE ${table} SET "resetHash"=$1,"resetExpiresAt"=now()+interval '15 minutes' WHERE email=$2 AND "emailVerified" AND ${allowed} AND ("resetExpiresAt" IS NULL OR "resetExpiresAt"<now()+interval '14 minutes') RETURNING id`,
      [key, email],
    );
    if (issued.rows.length) {
      try {
        await this.mail.deliverMessage(
          {
            email,
            subject: 'Settlix ' + app + ' password reset',
            text:
              'Use this single-use ' +
              app +
              ' reset token within 15 minutes:\n' +
              token +
              '\nIgnore this message if you did not request a reset.',
          },
          randomUUID(),
        );
      } catch {
        await this.store.pool.query(
          `UPDATE ${table} SET "resetHash"=null,"resetExpiresAt"=null WHERE "resetHash"=$1`,
          [key],
        );
        Logger.warn('Password reset delivery failed', 'PasswordRecovery');
      }
    }
    return {
      message: 'If an eligible account exists, a reset email will be sent.',
    };
  }
  async reset(app: App, token: string, password: string) {
    const { table, allowed, invalidate } = config[app];
    if (!password.trim() || Buffer.byteLength(password) > 72)
      throw new BadRequestException('Invalid password length');
    const key = digest(app, token);
    const predicate = `"resetHash"=$1 AND "resetExpiresAt">now() AND "emailVerified" AND ${allowed}`;
    const invalid = () =>
      new BadRequestException('Invalid or expired reset token');
    if (
      !(
        await this.store.pool.query(
          `SELECT 1 FROM ${table} WHERE ${predicate}`,
          [key],
        )
      ).rows.length
    )
      throw invalid();
    const changed = await this.store.pool.query(
      `UPDATE ${table} SET "resetHash"=null,"resetExpiresAt"=null,"passwordHash"=$2,"updatedAt"=now()${invalidate} WHERE ${predicate} RETURNING id`,
      [key, await hash(password, 10)],
    );
    if (!changed.rows.length) throw invalid();
    return { message: 'Password updated. Sign in again.' };
  }
}
