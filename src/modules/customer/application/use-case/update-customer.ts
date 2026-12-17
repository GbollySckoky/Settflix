import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  CustomerKey,
  UpdateCustomer,
} from '../../domain/entities/customer.entity.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
import { CustomerAccess } from '../customer-access.js';

@Injectable()
export class UpdateCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly access: CustomerAccess,
  ) {}
  async execute(userId: string, key: CustomerKey, changes: UpdateCustomer) {
    await this.access.check(userId, key.merchantId, 'write');
    if (!Object.values(changes).some((value) => value !== undefined))
      throw new BadRequestException('Supply at least one customer field');
    return this.customers.updateCustomer(key, changes);
  }
}
