import { appendAudit } from '../../../audit-log/infrastructure/append-audit.js';
import { isUniqueViolation } from '../../../../infrastructure/database/unique-violation.js';
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { MerchantProviderRepository } from '../../domain/repositories/merchant-provider.repository.js';
import type { MerchantProvider } from '../../domain/entities/merchant-provider.entity.js';

@Injectable()
export class PrismaMerchantProviderRepository extends MerchantProviderRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async connect(
    merchantId: string,
    provider: MerchantProvider['provider'],
    userId: string,
  ) {
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const saved = await tx.orm.public.MerchantProvider.create({
          merchantId,
          provider,
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'provider.connected',
          resourceId: saved.id,
          current: provider,
        });
        return saved;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Provider already registered');
      throw error;
    }
  }
  async list(merchantId: string) {
    return this.prisma.db.orm.public.MerchantProvider.where({ merchantId })
      .orderBy((p) => p.createdAt.desc())
      .all();
  }
  async findById(merchantId: string, id: string) {
    return (
      (await this.prisma.db.orm.public.MerchantProvider.where({
        merchantId,
        id,
      }).first()) ?? null
    );
  }

  async findByProvider(
    merchantId: string,
    provider: MerchantProvider['provider'],
  ) {
    return (
      (await this.prisma.db.orm.public.MerchantProvider.where({
        merchantId,
        provider,
      }).first()) ?? null
    );
  }

  async listActive(merchantId: string) {
    return this.prisma.db.orm.public.MerchantProvider.where({
      merchantId,
      isActive: true,
      isVerified: true,
    })
      .orderBy((p) => p.createdAt.desc())
      .all();
  }

  async setVerified(merchantId: string, id: string, isVerified: boolean) {
    return this.prisma.db.transaction(async (tx) => {
      const updated = await tx.orm.public.MerchantProvider.where({
        merchantId,
        id,
      }).update(
        isVerified
          ? { isVerified: true }
          : { isVerified: false, isActive: false },
      );
      if (!updated) throw new NotFoundException('Provider not found');
      await appendAudit(tx, {
        merchantId,
        actorType: 'system',
        action: 'provider.verification',
        resourceId: id,
        current: String(isVerified),
      });
      return updated;
    });
  }

  async setActive(
    merchantId: string,
    id: string,
    isActive: boolean,
    userId: string,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.MerchantProvider.where({ merchantId, id });
      const provider = await query.forUpdate().first();
      if (!provider) throw new NotFoundException('Provider not found');
      if (isActive && !provider.isVerified)
        throw new ConflictException('Verify the provider before activation');
      const updated = await query.update({ isActive });
      if (!updated) throw new NotFoundException('Provider not found');
      if (provider.isActive !== isActive)
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'provider.activation',
          resourceId: id,
          previous: String(provider.isActive),
          current: String(isActive),
        });
      return updated;
    });
  }
}
