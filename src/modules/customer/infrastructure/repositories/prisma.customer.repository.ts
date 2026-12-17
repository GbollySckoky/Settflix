import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { Page, pageBounds } from '../../../../common/pagination.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { CustomerRepository } from '../../domain/repositories/customer.repository.js';
import type {
  CreateCustomer,
  CustomerFilters,
  CustomerKey,
  FindCustomer,
  UpdateCustomer,
} from '../../domain/entities/customer.entity.js';

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function handleWriteError(error: unknown): never {
  if (
    error &&
    typeof error === 'object' &&
    (('sqlState' in error && error.sqlState === '23505') ||
      ('code' in error && (error.code === '23505' || error.code === 'P2002')))
  ) {
    throw new ConflictException(
      'Customer email already exists for this merchant',
    );
  }
  throw error;
}

@Injectable()
export class PrismaCustomerRepository extends CustomerRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create({
    merchantId,
    email,
    firstName,
    lastName,
    phone,
  }: CreateCustomer) {
    try {
      const customer = await this.prisma.db.orm.public.Customer.create({
        merchantId,
        email: normalizeEmail(email),
        firstName,
        lastName,
        phone,
      });
      return { email: customer.email, firstName: customer.firstName };
    } catch (error) {
      handleWriteError(error);
    }
  }

  async getCustomer({ merchantId, id }: CustomerKey) {
    return (
      (await this.prisma.db.orm.public.Customer.where({
        merchantId,
        id,
      }).first()) ?? null
    );
  }

  async findByEmail({ merchantId, email }: FindCustomer) {
    return (
      (await this.prisma.db.orm.public.Customer.where({
        merchantId,
        email: normalizeEmail(email),
      }).first()) ?? null
    );
  }

  async getCustomers(merchantId: string, filters: CustomerFilters = {}) {
    const bounds = pageBounds(filters);
    const { email, phone, search, createdFrom, createdTo } = filters;
    if (createdFrom && createdTo && createdFrom > createdTo)
      throw new BadRequestException('Invalid customer date range');
    let query = this.prisma.db.orm.public.Customer.where({ merchantId });
    if (email !== undefined)
      query = query.where({ email: normalizeEmail(email) });
    if (phone !== undefined) query = query.where({ phone });
    if (createdFrom) query = query.where((c) => c.createdAt.gte(createdFrom));
    if (createdTo) query = query.where((c) => c.createdAt.lte(createdTo));
    if (search?.trim()) {
      const pattern = '%' + search.trim().replace(/[\\%_]/g, '\\$&') + '%';
      query = query.where((c) =>
        or(
          c.firstName.ilike(pattern),
          c.lastName.ilike(pattern),
          c.email.ilike(pattern),
          c.phone.ilike(pattern),
        ),
      );
    }
    const [{ total }, customers] = await Promise.all([
      query.aggregate((a) => ({ total: a.count() })),
      query
        .orderBy([(c) => c.createdAt.desc(), (c) => c.id.desc()])
        .offset(bounds.offset)
        .limit(bounds.limit)
        .all(),
    ]);
    return new Page(customers, total, bounds);
  }

  async updateCustomer(
    { merchantId, id }: CustomerKey,
    changes: UpdateCustomer,
  ) {
    const { email, firstName, lastName, phone } = changes;
    const data = {
      ...(email !== undefined && { email: normalizeEmail(email) }),
      ...(firstName !== undefined && { firstName }),
      ...(lastName !== undefined && { lastName }),
      ...(phone !== undefined && { phone }),
    };
    if (!Object.keys(data).length)
      throw new BadRequestException('No customer fields supplied');
    try {
      const customer = await this.prisma.db.orm.public.Customer.where({
        merchantId,
        id,
      }).update(data);
      if (!customer) throw new NotFoundException('Customer not found');
      return customer;
    } catch (error) {
      handleWriteError(error);
    }
  }

  async deleteCustomer({ merchantId, id }: CustomerKey) {
    await this.prisma.db.transaction(async (tx) => {
      const { Customer, Payment } = tx.orm.public;
      const customer = Customer.where({ merchantId, id });
      if (!(await customer.forUpdate().select('id').first()))
        throw new NotFoundException('Customer not found');
      if (await Payment.where({ customerId: id }).select('id').first())
        throw new ConflictException(
          'Cannot delete a customer with payment history',
        );
      await customer.delete();
    });
  }
}
