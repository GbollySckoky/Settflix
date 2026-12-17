import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CustomerFilters,
  CustomerKey,
  FindCustomer,
  GetCustomer,
} from '../../domain/entities/customer.entity.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
import { CustomerAccess } from '../customer-access.js';

@Injectable()
export class GetCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly access: CustomerAccess,
  ) {}
  async execute(userId: string, key: CustomerKey) {
    await this.access.check(userId, key.merchantId, 'read');
    return this.requireCustomer(await this.customers.getCustomer(key));
  }
  async byEmail(userId: string, query: FindCustomer) {
    await this.access.check(userId, query.merchantId, 'read');
    return this.requireCustomer(await this.customers.findByEmail(query));
  }
  async list(userId: string, merchantId: string, filters: CustomerFilters) {
    await this.access.check(userId, merchantId, 'read');
    return this.customers.getCustomers(merchantId, filters);
  }
  private requireCustomer(customer: GetCustomer | null) {
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }
}
