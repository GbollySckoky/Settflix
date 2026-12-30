import type { Pagination } from '../../../../common/pagination.js';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { merchantInviteMail } from '../../../../infrastructure/mail/auth-mail.js';
import { mailLabel } from '../../../../infrastructure/mail/mail.queue.js';
import { mailName } from '../../../../infrastructure/mail/mail-template.js';
import { MailService } from '../../../../infrastructure/mail/mail.service.js';
import type { NewInvitation } from '../../domain/entities/merchant.entity.js';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';

@Injectable()
export class MerchantMemberUseCase {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly mail: MailService,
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
      const merchant = await this.merchants.findMerchantById(merchantId);
      if (!merchant) throw new NotFoundException('Merchant not found');
      // Deliver directly, so a failure revokes the invite and reaches the owner.
      await this.mail.deliverMessage(
        {
          email,
          ...merchantInviteMail(
            mailLabel(merchant.businessName),
            mailName(String(input.role)),
            token,
          ),
        },
        'merchant-invite-' + invite.id,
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
