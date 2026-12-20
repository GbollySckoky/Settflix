// Handles application logic and validation
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  AdminRepository,
  type Directory,
  type Records,
  type Reconciliations,
  type Transactions,
} from '../domain/admin.repository.js';
function validateRange(f: Records) {
  if (f.from && f.to && Date.parse(f.from) > Date.parse(f.to))
    throw new BadRequestException('from must be before or equal to to');
}
@Injectable()
export class AdminService {
  constructor(private readonly repo: AdminRepository) {}
  overview() {
    return this.repo.overview();
  }
  users(filters: Directory) {
    return this.repo.users(filters);
  }
  async user(id: string) {
    const row = await this.repo.user(id);
    if (!row) throw new NotFoundException('User not found');
    return row;
  }
  merchants(filters: Directory) {
    return this.repo.merchants(filters);
  }
  async merchant(id: string) {
    const row = await this.repo.merchant(id);
    if (!row) throw new NotFoundException('Merchant not found');
    return row;
  }
  transactions(filters: Transactions) {
    validateRange(filters);
    return this.repo.transactions(filters);
  }
  refunds(filters: Records) {
    validateRange(filters);
    return this.repo.refunds(filters);
  }
  settlements(filters: Records) {
    validateRange(filters);
    return this.repo.settlements(filters);
  }
  reconciliations(filters: Reconciliations) {
    validateRange(filters);
    return this.repo.reconciliations(filters);
  }
  auditLogs(filters: Records) {
    validateRange(filters);
    return this.repo.auditLogs(filters);
  }
  async merchantTransactions(id: string, filters: Transactions) {
    if (filters.merchantId && filters.merchantId !== id)
      throw new BadRequestException('Conflicting merchant IDs');
    await this.merchant(id);
    return this.transactions({ ...filters, merchantId: id });
  }
}
