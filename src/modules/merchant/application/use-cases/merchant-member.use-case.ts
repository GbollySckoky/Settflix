import type { Pagination } from '../../../../common/pagination.js';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AccountMailer } from '../../../../infrastructure/mail/account-mailer.js';
import type { NewInvitation } from '../../domain/entities/merchant.entity.js';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';

@Injectable()
export class MerchantMemberUseCase {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly mail: AccountMailer,
  ) {}
  async invite(
    invitedById: string,
    merchantId: string,
    input: Pick<NewInvitation, 'email' | 'firstName' | 'lastName' | 'role'>,
  ) {
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const email = input.email.toLowerCase();
    const invite = await this.merchants.invite({
      invitedById,
      merchantId,
      email,
      firstName: input.firstName,
      lastName: input.lastName,
      role: input.role,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    try {
      await this.mail.send(
        email,
        'Settflix merchant invitation',
        [
          'You have been invited to join merchant ' +
            merchantId +
            ' as ' +
            input.role +
            '.',
          'Sign in with this email address or register using this invitation token and verify your email.',
          'Use this invitation token within 24 hours to join:',
          token,
        ].join('\n'),
      );
      return invite;
    } catch (error) {
      await this.merchants.revokePending(tokenHash);
      throw error;
    }
  }
  accept(userId: string, token: string) {
    return this.merchants.accept(
      userId,
      createHash('sha256').update(token).digest('hex'),
    );
  }
  async getMerchantMembers(
    userId: string,
    merchantId: string,
    pagination: Pagination,
  ) {
    if (!(await this.merchants.isMember(userId, merchantId)))
      throw new ForbiddenException();
    return this.merchants.GetMerchantMembers(merchantId, pagination);
  }
}
