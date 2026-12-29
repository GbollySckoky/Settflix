import { createHash, randomBytes } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import type { ApiKeyEnvironment } from '../../payment/domain/enum/api-key-environment.js';
import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class ApiKeyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly merchants: MerchantRepository,
  ) {}

  async create(
    userId: string,
    merchantId: string,
    input: {
      name: string;
      environment: ApiKeyEnvironment;
      expiresAt?: Date | string;
    },
  ) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage API keys',
      );
    const token = `sk_${input.environment.toLowerCase()}_${randomBytes(32).toString('base64url')}`;
    const row = await this.prisma.db.transaction(async (tx) => {
      const created = await tx.orm.public.MerchantApiKey.create({
        merchantId,
        name: input.name.trim(),
        environment: input.environment,
        keyHash: digest(token),
        keyPreview: token.slice(0, 15),
        createdById: userId,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      });
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'api_key.created',
        resourceId: created.id,
        current: input.environment,
      });
      return created;
    });
    const { keyHash: _secret, ...publicKey } = row;
    return { ...publicKey, key: token };
  }

  async list(userId: string, merchantId: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage API keys',
      );
    const rows = await this.prisma.db.orm.public.MerchantApiKey.where({
      merchantId,
    })
      .orderBy((key) => key.createdAt.desc())
      .all();
    return rows.map(({ keyHash: _secret, ...key }) => key);
  }

  async revoke(userId: string, merchantId: string, id: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage API keys',
      );
    await this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.MerchantApiKey.where({ id, merchantId });
      const key = await query.forUpdate().first();
      if (!key) throw new NotFoundException('API key not found');
      if (!key.isActive || key.revokedAt) return;
      await query.update({ isActive: false, revokedAt: new Date() });
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'api_key.revoked',
        resourceId: id,
        previous: 'active',
        current: 'revoked',
      });
    });
    return { id, revoked: true };
  }

  async authenticate(merchantId: string, token: string) {
    if (!/^sk_(test|live)_[A-Za-z0-9_-]{32,}$/.test(token)) return null;
    const row = await this.prisma.db.orm.public.MerchantApiKey.where({
      merchantId,
      keyHash: digest(token),
      isActive: true,
      revokedAt: null,
    }).first();
    if (!row || (row.expiresAt && row.expiresAt.getTime() <= Date.now()))
      return null;
    const merchant = await this.prisma.db.orm.public.Merchant.where({
      id: merchantId,
      status: 'ACTIVE',
    })
      .select('id')
      .first();
    if (!merchant) return null;
    await this.prisma.db.orm.public.MerchantApiKey.where({ id: row.id }).update(
      {
        lastUsedAt: new Date(),
      },
    );
    return {
      id: row.id,
      merchantId: row.merchantId,
      createdById: row.createdById,
    };
  }
}
