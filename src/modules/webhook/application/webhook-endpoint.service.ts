import { randomBytes } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { encryptWebhookSecret } from '../infrastructure/webhook-secrets.js';
import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import { validateWebhookTarget } from '../infrastructure/webhook-target.js';

@Injectable()
export class WebhookEndpointService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly merchants: MerchantRepository,
  ) {}
  private async owner(userId: string, merchantId: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException(
        'Only the merchant owner can manage webhook endpoints',
      );
  }
  async create(
    userId: string,
    merchantId: string,
    input: { url: string; events: string[] },
  ) {
    await this.owner(userId, merchantId);
    try {
      await validateWebhookTarget(input.url);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid webhook URL',
      );
    }
    const secret = randomBytes(32).toString('base64url');
    const endpoint = await this.prisma.db.transaction(async (tx) => {
      const created = await tx.orm.public.MerchantWebhookEndpoint.create({
        merchantId,
        url: input.url,
        events: input.events,
        secretEncrypted: encryptWebhookSecret(this.config, secret),
      });
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'webhook.endpoint_created',
        resourceId: created.id,
        current: 'active',
      });
      return created;
    });
    const { secretEncrypted: _secret, ...publicEndpoint } = endpoint;
    return { ...publicEndpoint, signingSecret: secret };
  }
  async list(userId: string, merchantId: string) {
    await this.owner(userId, merchantId);
    const rows = await this.prisma.db.orm.public.MerchantWebhookEndpoint.where({
      merchantId,
    })
      .orderBy((row) => row.createdAt.desc())
      .all();
    return rows.map(({ secretEncrypted: _secret, ...row }) => row);
  }
  async disable(userId: string, merchantId: string, id: string) {
    await this.owner(userId, merchantId);
    const row = await this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.MerchantWebhookEndpoint.where({
        merchantId,
        id,
      });
      const current = await query.forUpdate().first();
      if (!current) throw new NotFoundException('Webhook endpoint not found');
      if (current.isActive) {
        await query.update({ isActive: false });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'webhook.endpoint_disabled',
          resourceId: id,
          previous: 'active',
          current: 'disabled',
        });
      }
      return current;
    });
    return { id, isActive: false };
  }
}
