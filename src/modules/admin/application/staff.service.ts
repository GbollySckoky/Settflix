import { Injectable, BadRequestException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { hash as hashPassword } from 'bcrypt';
import { MailService } from '../../../infrastructure/mail/mail.service.js';
import { StaffStore } from '../infrastructure/staff-store.js';
import type { PlatformRole } from '../domain/admin.repository.js';
import type { Pagination } from '../../../common/pagination.js';

const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');
@Injectable()
export class StaffService {
  constructor(
    private readonly store: StaffStore,
    private readonly mail: MailService,
  ) {}
  async invite(
    actor: string,
    input: {
      email: string;
      firstName: string;
      lastName: string;
      role: PlatformRole;
    },
  ) {
    const token = randomBytes(32).toString('hex');
    const email = input.email.toLowerCase();
    const invite = await this.store.invite(
      actor,
      { ...input, email },
      digest(token),
    );
    try {
      await this.mail.sendStaffInvite({ email, token, id: invite.id });
    } catch (error) {
      await this.store.revoke(invite.id);
      throw error;
    }
    return invite;
  }
  async accept(token: string, password: string) {
    const hash = digest(token);
    await this.store.lookup(hash);
    if (
      password.length < 12 ||
      Buffer.byteLength(password) > 72 ||
      !password.trim()
    )
      throw new BadRequestException(
        'New passwords require at least 12 characters and at most 72 bytes',
      );
    return this.store.accept(hash, await hashPassword(password, 10));
  }
  pending(filters: Pagination) {
    return this.store.pending(filters);
  }
  list(filters: Pagination) {
    return this.store.list(filters);
  }
  change(
    actor: string,
    id: string,
    change: { role: PlatformRole } | { isActive: boolean },
  ) {
    return this.store.change(actor, id, change);
  }
  revoke(actor: string, id: string) {
    return this.store.revoke(id, actor);
  }
}
