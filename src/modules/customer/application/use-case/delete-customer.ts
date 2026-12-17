import { Injectable } from '@nestjs/common';
import type { CustomerKey } from '../../domain/entities/customer.entity.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
import { CustomerAccess } from '../customer-access.js';

@Injectable()
export class DeleteCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly access: CustomerAccess,
  ) {}
  async execute(userId: string, key: CustomerKey) {
    await this.access.check(userId, key.merchantId, 'delete');
    await this.customers.deleteCustomer(key);
  }
}
