import { Injectable } from '@nestjs/common';
import { Page, pageBounds } from '../../../common/pagination.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { AuditLogRepository, type AuditFilters } from '../domain/audit-log.js';
@Injectable()
export class PrismaAuditLogRepository extends AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async list(merchantId: string, filters: AuditFilters) {
    const bounds = pageBounds(filters);
    let query = this.prisma.db.orm.public.AuditLog.where({ merchantId });
    const { action, actorId, resourceId, from, to } = filters;
    if (action) query = query.where({ action });
    if (actorId) query = query.where({ actorId });
    if (resourceId) query = query.where({ resourceId });
    if (from) query = query.where((row) => row.createdAt.gte(new Date(from)));
    if (to) query = query.where((row) => row.createdAt.lte(new Date(to)));
    const [{ total }, data] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy([(r) => r.createdAt.desc(), (r) => r.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(data, total, bounds);
  }
  async get(merchantId: string, id: string) {
    return (
      (await this.prisma.db.orm.public.AuditLog.where({
        merchantId,
        id,
      }).first()) ?? null
    );
  }
}
