import { ConflictException, Injectable } from '@nestjs/common';
import type { CreateCustomer } from '../../domain/entities/customer.entity.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
export type GuestDetails = Omit<CreateCustomer, 'merchantId'>;

@Injectable()
export class CheckoutCustomerUseCase {
  constructor(private readonly customers: CustomerRepository) {}
  async assertSameEmail(merchantId: string, id: string, email: string) {
    const customer = await this.customers.findByEmail({ merchantId, email });
    if (customer?.id !== id)
      throw new ConflictException(
        'Checkout already initialized for another customer',
      );
  }
  async resolve(merchantId: string, details: GuestDetails) {
    const key = { merchantId, email: details.email.trim().toLowerCase() };
    const existing = await this.customers.findByEmail(key);
    // A guest knowing an email address cannot authorize editing its saved profile.
    if (existing) return existing;
    try {
      return await this.customers.create({ ...details, ...key });
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error;
      // Another checkout may have inserted this merchant/email pair concurrently.
      const winner = await this.customers.findByEmail(key);
      if (!winner) throw error;
      return winner;
    }
  }
}
