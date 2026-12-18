import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { it, expect, vi } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { PrismaCustomerRepository } from './prisma.customer.repository.js';

const key = { merchantId: 'm1', id: 'c1' };
const data = {
  merchantId: 'm1',
  firstName: 'Sam',
  lastName: 'Lee',
  email: 'Sam@example.com',
  phone: '123',
};
function setup() {
  const Customer = {
    create: vi.fn(),
    where: vi.fn().mockReturnThis(),
    first: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    select: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    aggregate: vi.fn().mockResolvedValue({ total: 13 }),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([data]),
  };
  const Payment = {
    where: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
  };
  const orm = { public: { Customer, Payment } };
  const db = { orm, transaction: vi.fn(async (callback) => callback({ orm })) };
  return {
    repo: new PrismaCustomerRepository({ db } as unknown as PrismaService),
    Customer,
    Payment,
  };
}

it('normalizes email and returns the created customer including its ID', async () => {
  const { repo, Customer } = setup();
  Customer.create.mockResolvedValue({
    ...data,
    id: 'c1',
    email: 'sam@example.com',
  });
  expect(await repo.create(data)).toEqual({
    ...data,
    id: 'c1',
    email: 'sam@example.com',
    firstName: 'Sam',
  });
  expect(Customer.create).toHaveBeenCalledWith({
    ...data,
    email: 'sam@example.com',
  });
});

it('reports duplicates and propagates unrelated errors', async () => {
  const { repo, Customer } = setup();
  Customer.create
    .mockRejectedValueOnce({ sqlState: '23505' })
    .mockRejectedValueOnce(new Error('offline'));
  await expect(repo.create(data)).rejects.toThrow(ConflictException);
  await expect(repo.create(data)).rejects.toThrow('offline');
});

it('scopes both lookups by merchant and returns null for missing rows', async () => {
  const { repo, Customer } = setup();
  expect(await repo.getCustomer(key)).toBeNull();
  expect(Customer.where).toHaveBeenCalledWith(key);
  expect(await repo.findByEmail(data)).toBeNull();
  expect(Customer.where).toHaveBeenCalledWith({
    merchantId: 'm1',
    email: 'sam@example.com',
  });
});

it('filters before counting and applying page bounds', async () => {
  const { repo, Customer } = setup();
  const result = await repo.getCustomers('m1', {
    page: 2,
    limit: 10,
    phone: '123',
    email: data.email,
  });
  expect(Customer.where.mock.calls).toEqual([
    [{ merchantId: 'm1' }],
    [{ email: 'sam@example.com' }],
    [{ phone: '123' }],
  ]);
  expect(Customer.where).toHaveBeenCalledBefore(Customer.aggregate);
  expect(Customer.offset).toHaveBeenCalledWith(10);
  expect(Customer.limit).toHaveBeenCalledWith(10);
  expect(result.pagination).toEqual({
    page: 2,
    limit: 10,
    total: 13,
    totalPages: 2,
  });
});

it('rejects inverted date filters', async () => {
  const { repo } = setup();
  await expect(
    repo.getCustomers('m1', {
      createdFrom: new Date(10),
      createdTo: new Date(0),
    }),
  ).rejects.toThrow(BadRequestException);
});

it('only updates editable fields and never transfers a customer', async () => {
  const { repo, Customer } = setup();
  const changes = { phone: '456', merchantId: 'm2', id: 'other' };
  Customer.update.mockResolvedValue({ ...data, phone: '456' });
  await repo.updateCustomer(key, changes);
  expect(Customer.where).toHaveBeenCalledWith(key);
  expect(Customer.update).toHaveBeenCalledWith({ phone: '456' });
  await expect(repo.updateCustomer(key, {})).rejects.toThrow(
    BadRequestException,
  );
});

it('rejects updates and deletes outside the merchant', async () => {
  const { repo, Customer } = setup();
  await expect(repo.updateCustomer(key, { phone: '456' })).rejects.toThrow(
    NotFoundException,
  );
  await expect(repo.deleteCustomer(key)).rejects.toThrow(NotFoundException);
  expect(Customer.delete).not.toHaveBeenCalled();
});

it('checks payment history under a lock before deletion', async () => {
  const { repo, Customer, Payment } = setup();
  Customer.first.mockResolvedValue(key);
  Payment.first.mockResolvedValueOnce({ id: 'p1' }).mockResolvedValueOnce(null);
  await expect(repo.deleteCustomer(key)).rejects.toThrow(ConflictException);
  expect(Customer.delete).not.toHaveBeenCalled();
  await repo.deleteCustomer(key);
  expect(Customer.where).toHaveBeenCalledWith(key);
  expect(Customer.forUpdate).toHaveBeenCalledBefore(Payment.first);
  expect(Payment.where).toHaveBeenCalledWith({ customerId: key.id });
  expect(Customer.delete).toHaveBeenCalledOnce();
});
