import { Injectable } from '@nestjs/common';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { CreateMerchant } from '../../domain/entities/merchant.entity.js';

import type { MerchantInterface } from '../../presentation/interface/merchant.interface.js';
import type { MerchantMemberInterface } from '../../presentation/interface/merchant-member.interface.js';
import { MerchantRole } from '../../presentation/enum/merchant.role.js';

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

  async createMerchant(
    data: CreateMerchant,
  ): Promise<Pick<MerchantInterface, 'id' | 'businessName'>> {
    const merchant = await this.prisma.db.orm.public.Merchant.create(data);
    return { id: merchant.id, businessName: merchant.businessName };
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

  async GetMerchantMembers(
    merchantId: string,
  ): Promise<MerchantMemberInterface[]> {
    const members = await this.prisma.db.orm.public.MerchantMember.where({
      merchantId,
    })
      .select('id', 'merchantId', 'userId', 'role')
      .all();
    return members.map((member) => ({
      ...member,
      role: MerchantRole[member.role],
    }));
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
}
