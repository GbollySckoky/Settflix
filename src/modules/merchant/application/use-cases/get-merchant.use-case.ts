import type { Pagination } from '../../../../common/pagination.js';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';

@Injectable()
export class GetMerchantUseCase {
  constructor(private readonly merchants: MerchantRepository) {}
  execute(userId: string, pagination: Pagination) {
    return this.merchants.findForUser(userId, pagination);
  }
  async findMerchantById(userId: string, id: string) {
    if (!(await this.merchants.isMember(userId, id)))
      throw new ForbiddenException();
    return this.merchants.findMerchantById(id);
  }
}
