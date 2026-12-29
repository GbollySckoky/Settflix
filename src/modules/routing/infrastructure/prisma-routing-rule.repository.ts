import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { isUniqueViolation } from '../../../infrastructure/database/unique-violation.js';
import { appendAudit } from '../../audit-log/infrastructure/append-audit.js';
import {
  RoutingRuleRepository,
  type RoutingRuleInput,
} from '../domain/routing-rule.repository.js';

@Injectable()
export class PrismaRoutingRuleRepository extends RoutingRuleRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async list(merchantId: string) {
    return await this.prisma.db.orm.public.RoutingRule.where({ merchantId })
      .orderBy([(rule) => rule.priority.asc(), (rule) => rule.createdAt.asc()])
      .all();
  }
  async create(merchantId: string, userId: string, input: RoutingRuleInput) {
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const row = await tx.orm.public.RoutingRule.create({
          merchantId,
          ...input,
        });
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'routing.rule_created',
          resourceId: row.id,
          current: input.strategy,
        });
        return row;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Routing rule name already exists');
      throw error;
    }
  }
  async update(
    merchantId: string,
    userId: string,
    id: string,
    input: Partial<RoutingRuleInput>,
  ) {
    try {
      return await this.prisma.db.transaction(async (tx) => {
        const query = tx.orm.public.RoutingRule.where({ merchantId, id });
        const previous = await query.forUpdate().first();
        if (!previous) throw new NotFoundException('Routing rule not found');
        const row = await query.update(input);
        if (!row) throw new NotFoundException('Routing rule not found');
        await appendAudit(tx, {
          merchantId,
          actorType: 'user',
          actorId: userId,
          action: 'routing.rule_updated',
          resourceId: id,
          previous: previous.strategy,
          current: row.strategy,
        });
        return row;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Routing rule name already exists');
      throw error;
    }
  }
  async remove(merchantId: string, userId: string, id: string) {
    await this.prisma.db.transaction(async (tx) => {
      const query = tx.orm.public.RoutingRule.where({ merchantId, id });
      const previous = await query.forUpdate().first();
      if (!previous) throw new NotFoundException('Routing rule not found');
      await query.delete();
      await appendAudit(tx, {
        merchantId,
        actorType: 'user',
        actorId: userId,
        action: 'routing.rule_deleted',
        resourceId: id,
        previous: previous.strategy,
        current: 'deleted',
      });
    });
  }
}
