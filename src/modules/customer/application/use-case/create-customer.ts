import { Injectable } from '@nestjs/common';
import type { CreateCustomer } from '../../domain/entities/customer.entity.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
import { CustomerAccess } from '../customer-access.js';

@Injectable()
export class CreateCustomerUseCase {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly access: CustomerAccess,
  ) {}
  async execute(
    userId: string,
    merchantId: string,
    input: Omit<CreateCustomer, 'merchantId'>,
  ) {
    await this.access.check(userId, merchantId, 'write');
    return this.customers.create({ ...input, merchantId });
  }
}
