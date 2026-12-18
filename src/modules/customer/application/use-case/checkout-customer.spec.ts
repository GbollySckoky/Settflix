import { ConflictException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { CheckoutCustomerUseCase } from './checkout-customer.js';
import type { CustomerRepository } from '../../domain/repositories/customer.repository.js';

const details = {
  email: ' Sam@Example.com ',
  firstName: 'Sam',
  lastName: 'Lee',
  phone: '123',
};
const saved = {
  ...details,
  id: 'c',
  merchantId: 'm',
  email: 'sam@example.com',
  phone: '456',
};
function setup() {
  const repo = {
    findByEmail: vi.fn(),
    create: vi.fn(),
    updateCustomer: vi.fn(),
  };
  return {
    repo,
    checkout: new CheckoutCustomerUseCase(
      repo as unknown as CustomerRepository,
    ),
  };
}
it('reuses the scoped email without replacing saved details', async () => {
  const { repo, checkout } = setup();
  repo.findByEmail.mockResolvedValue(saved);
  expect(await checkout.resolve('m', details)).toEqual(saved);
  expect(repo.findByEmail).toHaveBeenCalledWith({
    merchantId: 'm',
    email: saved.email,
  });
  expect(repo.create).not.toHaveBeenCalled();
  expect(repo.updateCustomer).not.toHaveBeenCalled();
});
it('recovers when a concurrent checkout creates the same customer first', async () => {
  const { repo, checkout } = setup();
  repo.findByEmail.mockResolvedValueOnce(null).mockResolvedValueOnce(saved);
  repo.create.mockRejectedValue(new ConflictException());
  expect(await checkout.resolve('m', details)).toEqual(saved);
  expect(repo.findByEmail).toHaveBeenCalledTimes(2);
  expect(repo.create).toHaveBeenCalledTimes(1);
});
