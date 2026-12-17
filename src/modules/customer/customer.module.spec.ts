import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { it, expect, vi } from 'vitest';
import { Page } from '../../common/pagination.js';
import { ResponseInterceptor } from '../../common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from '../../common/presentation/pipe/validation.pipe.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { createApiDocument } from '../../swagger.js';
import { MerchantRole } from '../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../merchant/domain/repository/merchant.repository.js';
import { CustomerModule } from './customer.module.js';
import { CustomerRepository } from './domain/repositories/customer.repository.js';

it('enforces merchant access, validates input and delegates customer routes', async () => {
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const id = '550e8400-e29b-41d4-a716-446655440001';
  const path = '/merchants/' + merchantId + '/customers';
  const body = {
    email: 'sam@example.com',
    firstName: 'Sam',
    lastName: 'Lee',
    phone: '+2348012345678',
  };
  const customer = { ...body, merchantId, id };
  const key = 'test-only';
  const customers = {
    create: vi
      .fn()
      .mockResolvedValue({ email: body.email, firstName: body.firstName }),
    getCustomers: vi
      .fn()
      .mockResolvedValue(new Page([customer], 3, { page: 2, limit: 2 })),
    getCustomer: vi.fn().mockResolvedValue(customer),
    findByEmail: vi.fn().mockResolvedValue(customer),
    updateCustomer: vi.fn().mockResolvedValue(customer),
    deleteCustomer: vi.fn(),
  };
  const getMemberRole = vi.fn().mockResolvedValue(null);
  const module = await Test.createTestingModule({ imports: [CustomerModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(CustomerRepository)
    .useValue(customers)
    .overrideProvider(MerchantRepository)
    .useValue({ getMemberRole })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    expect(
      createApiDocument(app).paths['/merchants/{merchantId}/customers']?.get,
    ).toBeDefined();
    const api = request(app.getHttpServer());
    const auth =
      'Bearer ' +
      new JwtService({ secret: key }).sign({ sub: 'caller', role: 'OWNER' });
    await api.get(path).expect(401);
    await api.get(path).set('Authorization', auth).expect(403);
    expect(customers.getCustomers).not.toHaveBeenCalled();
    expect(getMemberRole).toHaveBeenCalledWith('caller', merchantId);
    getMemberRole.mockResolvedValue(MerchantRole.VIEWER);
    await api
      .get(path + '?page=2&limit=2&search=Sam&createdFrom=2026-01-01')
      .set('Authorization', auth)
      .expect(200, {
        success: true,
        data: [customer],
        pagination: { page: 2, limit: 2, total: 3, totalPages: 2 },
      });
    expect(customers.getCustomers).toHaveBeenCalledWith(
      merchantId,
      expect.objectContaining({
        search: 'Sam',
        page: 2,
        limit: 2,
        createdFrom: new Date('2026-01-01'),
      }),
    );
    await api
      .get(path + '/by-email')
      .query({ email: body.email })
      .set('Authorization', auth)
      .expect(200);
    expect(customers.findByEmail).toHaveBeenCalledWith({
      merchantId,
      email: body.email,
    });
    await api
      .get(path + '/' + id)
      .set('Authorization', auth)
      .expect(200);
    expect(customers.getCustomer).toHaveBeenCalledWith({ merchantId, id });
    customers.getCustomer.mockResolvedValueOnce(null);
    await api
      .get(path + '/' + id)
      .set('Authorization', auth)
      .expect(404);
    await api.post(path).set('Authorization', auth).send(body).expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.ADMIN);
    await api
      .post(path)
      .set('Authorization', auth)
      .send({ ...body, merchantId: id })
      .expect(400);
    await api.post(path).set('Authorization', auth).send(body).expect(201);
    expect(customers.create).toHaveBeenCalledExactlyOnceWith({
      ...body,
      merchantId,
    });
    await api
      .patch(path + '/' + id)
      .set('Authorization', auth)
      .send({})
      .expect(400);
    await api
      .patch(path + '/' + id)
      .set('Authorization', auth)
      .send({ email: null })
      .expect(400);
    await api
      .patch(path + '/' + id)
      .set('Authorization', auth)
      .send({ phone: '123' })
      .expect(200);
    expect(customers.updateCustomer).toHaveBeenCalledWith(
      { merchantId, id },
      expect.objectContaining({ phone: '123' }),
    );
    await api
      .delete(path + '/' + id)
      .set('Authorization', auth)
      .expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    await api
      .delete(path + '/' + id)
      .set('Authorization', auth)
      .expect(204);
    expect(customers.deleteCustomer).toHaveBeenCalledExactlyOnceWith({
      merchantId,
      id,
    });
  } finally {
    await app.close();
  }
});
