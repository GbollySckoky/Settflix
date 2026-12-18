import { Injectable } from '@nestjs/common';
import { PaymentAccess } from '../payment-access.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';
import type { Pagination } from '../../../../common/pagination.js';
@Injectable()
export class GetTransactionsUseCase {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly access: PaymentAccess,
  ) {}
  async list(userId: string, merchantId: string, pagination: Pagination) {
    await this.access.check(userId, merchantId);
    return this.payments.getTransactions(merchantId, pagination);
  }
}
