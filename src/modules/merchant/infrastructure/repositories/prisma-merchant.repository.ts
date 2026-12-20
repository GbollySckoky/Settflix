import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import {
  Page,
  pageBounds,
  type Pagination,
} from '../../../../common/pagination.js';
import {
  Injectable,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import {
  invitationRoles,
  type NewInvitation,
  type CreateMerchant,
} from '../../domain/entities/merchant.entity.js';

import type { MerchantInterface } from '../../presentation/interface/merchant.interface.js';
import type { MerchantMemberInterface } from '../../presentation/interface/merchant-member.interface.js';
import { MerchantRole } from '../../domain/enum/merchant.role.js';

const roleNames = {
  [MerchantRole.OWNER]: 'OWNER',
  [MerchantRole.ADMIN]: 'ADMIN',
  [MerchantRole.DEVELOPER]: 'DEVELOPER',
  [MerchantRole.FINANCE]: 'FINANCE',
  [MerchantRole.VIEWER]: 'VIEWER',
} as const satisfies Record<MerchantRole, keyof typeof MerchantRole>;

@Injectable()
export class PrismaMerchantRepository extends MerchantRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async canAcceptPayments(id: string) {
    const merchant = await this.prisma.db.orm.public.Merchant.whereUnique({
      id,
    })
      .select('status')
      .first();
    return merchant?.status === 'ACTIVE';
  }
  async createMerchant(
    data: CreateMerchant,
  ): Promise<Pick<MerchantInterface, 'id' | 'businessName'>> {
    return this.prisma.db.transaction(async (tx) => {
      const { User, Merchant, MerchantMember } = tx.orm.public;
      const user = await User.whereUnique({ id: data.createdById })
        .forUpdate()
        .first();
      if (!user?.emailVerified)
        throw new ForbiddenException('Verified account required');
      if (!user.firstMerchantEligible) {
        const owner = await MerchantMember.where({
          userId: user.id,
          role: 'OWNER',
        })
          .forUpdate()
          .first();
        if (!owner) throw new ForbiddenException('Merchant ownership required');
      }
      const merchant = await Merchant.create(data);
      await MerchantMember.create({
        merchantId: merchant.id,
        userId: user.id,
        role: 'OWNER',
      });
      if (user.firstMerchantEligible)
        await User.whereUnique({ id: user.id }).update({
          firstMerchantEligible: false,
        });
      await appendAudit(tx, {
        merchantId: merchant.id,
        actorType: 'user',
        actorId: user.id,
        action: 'merchant.created',
        resourceId: merchant.id,
      });
      return { id: merchant.id, businessName: merchant.businessName };
    });
  }

  async invite(data: NewInvitation) {
    return this.prisma.db.transaction(async (tx) => {
      const { MerchantMember, MerchantInvitation, User } = tx.orm.public;
      const { merchantId, invitedById, email } = data;
      const owner = await MerchantMember.where({
        merchantId,
        userId: invitedById,
        role: 'OWNER',
      })
        .forUpdate()
        .first();
      if (!owner)
        throw new ForbiddenException(
          'Only this merchant’s owner can invite members',
        );
      if (!invitationRoles.includes(data.role))
        throw new BadRequestException('Invalid invitation role');
      const recipient = await User.whereUnique({ email }).first();
      if (
        recipient &&
        (await MerchantMember.where({
          merchantId,
          userId: recipient.id,
        }).first())
      )
        throw new ConflictException('Already a member');
      // A replacement invitation invalidates earlier links for this merchant and email.
      await MerchantInvitation.where({
        merchantId,
        email,
        status: 'PENDING',
      }).updateAll({ status: 'REVOKED' });
      const { id, expiresAt } = await MerchantInvitation.create(data);
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: invitedById,
        action: 'invitation.created',
        resourceId: id,
        current: data.role,
      });
      return { id, expiresAt };
    });
  }

  async revokePending(tokenHash: string) {
    await this.prisma.db.orm.public.MerchantInvitation.where({
      tokenHash,
      status: 'PENDING',
    }).updateAll({ status: 'REVOKED' });
  }

  async accept(userId: string, tokenHash: string) {
    return this.prisma.db.transaction(async (tx) => {
      const { User, MerchantInvitation, MerchantMember } = tx.orm.public;
      const user = await User.whereUnique({ id: userId }).forUpdate().first();
      if (!user?.emailVerified)
        throw new ForbiddenException('Verified account required');
      const invite = await MerchantInvitation.whereUnique({ tokenHash })
        .forUpdate()
        .first();
      if (
        !invite ||
        invite.status !== 'PENDING' ||
        invite.expiresAt.getTime() <= Date.now() ||
        invite.role === 'OWNER'
      )
        throw new BadRequestException('Invalid or expired invitation');
      if (invite.email !== user.email.toLowerCase())
        throw new ForbiddenException('Invitation belongs to another account');
      const { merchantId, role } = invite;
      if (
        !(await MerchantMember.where({
          merchantId,
          userId: invite.invitedById,
          role: 'OWNER',
        }).first())
      )
        throw new ForbiddenException('Inviter no longer owns this merchant');
      if (await MerchantMember.where({ merchantId, userId }).first())
        throw new ConflictException('Already a member');
      await MerchantMember.create({
        merchantId,
        userId,
        role,
        merchantInvitationId: invite.id,
      });
      await MerchantInvitation.whereUnique({ id: invite.id }).update({
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      });
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'invitation.accepted',
        resourceId: invite.id,
        current: role,
      });
      return { merchantId, role };
    });
  }

  async getMemberRole(userId: string, merchantId: string) {
    const member = await this.prisma.db.orm.public.MerchantMember.where({
      userId,
      merchantId,
    })
      .select('role')
      .first();
    return member ? MerchantRole[member.role] : null;
  }

  async isMember(userId: string, merchantId: string) {
    return !!(await this.prisma.db.orm.public.MerchantMember.where({
      userId,
      merchantId,
    }).first());
  }

  async findForUser(userId: string, pagination?: Pagination) {
    const bounds = pageBounds(pagination);
    const { MerchantMember, Merchant } = this.prisma.db.orm.public;
    const memberships = MerchantMember.where({ userId });
    const [{ total }, links] = await Promise.all([
      memberships.aggregate((a) => ({ total: a.count() })),
      memberships
        .orderBy((m) => m.merchantId.asc())
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select('merchantId')
        .all(),
    ]);
    const merchants = links.length
      ? await Merchant.where((m) => m.id.in(links.map((l) => l.merchantId)))
          .orderBy((m) => m.id.asc())
          .all()
      : [];
    return new Page(merchants, total, bounds);
  }

  async findMerchantById(id: string): Promise<MerchantInterface | null> {
    return (
      (await this.prisma.db.orm.public.Merchant.whereUnique({ id }).first()) ??
      null
    );
  }

  async findMerchantByBusinessName(
    businessName: string,
  ): Promise<MerchantInterface | null> {
    return (
      (await this.prisma.db.orm.public.Merchant.where({
        businessName,
      }).first()) ?? null
    );
  }

  async createMerchantMember(
    data: Omit<MerchantMemberInterface, 'id'>,
  ): Promise<Pick<MerchantMemberInterface, 'id' | 'userId'>> {
    const member = await this.prisma.db.orm.public.MerchantMember.create({
      ...data,
      role: roleNames[data.role],
    });
    return { id: member.id, userId: member.userId };
  }

  async GetMerchantMembers(merchantId: string, pagination?: Pagination) {
    const bounds = pageBounds(pagination);
    const query = this.prisma.db.orm.public.MerchantMember.where({
      merchantId,
    });
    const [{ total }, members] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy((m) => m.id.asc())
        .offset(bounds.offset)
        .limit(bounds.limit)
        .select('id', 'merchantId', 'userId', 'role')
        .all(),
    ]);
    return new Page(
      members.map((member) => ({ ...member, role: MerchantRole[member.role] })),
      total,
      bounds,
    );
  }

  async findMerchantMemberById(
    id: string,
  ): Promise<MerchantMemberInterface | null> {
    const member = await this.prisma.db.orm.public.MerchantMember.whereUnique({
      id,
    })
      .select('id', 'merchantId', 'userId', 'role')
      .first();
    return member ? { ...member, role: MerchantRole[member.role] } : null;
  }

  async findMerchant(pagination?: Pagination) {
    const bounds = pageBounds(pagination);
    const query = this.prisma.db.orm.public.Merchant;
    const [{ total }, merchants] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy((m) => m.id.asc())
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(merchants, total, bounds);
  }
}
