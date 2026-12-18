import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MerchantRepository } from '../../merchant/domain/repository/merchant.repository.js';
import { MerchantRole } from '../../merchant/domain/enum/merchant.role.js';
import { AuditLogRepository, type AuditFilters } from '../domain/audit-log.js';
@Injectable()
export class AuditLogService {
  constructor(
    private readonly merchants: MerchantRepository,
    private readonly logs: AuditLogRepository,
  ) {}
  private async authorize(userId: string, merchantId: string) {
    if (
      (await this.merchants.getMemberRole(userId, merchantId)) !==
      MerchantRole.OWNER
    )
      throw new ForbiddenException('Merchant owner access required');
  }
  async list(userId: string, merchantId: string, filters: AuditFilters) {
    await this.authorize(userId, merchantId);
    if (
      filters.from &&
      filters.to &&
      Date.parse(filters.from) > Date.parse(filters.to)
    )
      throw new BadRequestException('from must be on or before to');
    return this.logs.list(merchantId, filters);
  }
  async get(userId: string, merchantId: string, id: string) {
    await this.authorize(userId, merchantId);
    const entry = await this.logs.get(merchantId, id);
    if (!entry) throw new NotFoundException('Audit entry not found');
    return entry;
  }
}
