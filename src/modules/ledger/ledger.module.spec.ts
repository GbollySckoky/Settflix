import { SessionAccess } from '../auth/application/session-access.js';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { it, expect, vi } from 'vitest';
import { ResponseInterceptor } from '../../common/presentation/interceptor/response.interceptor.js';
import { CustomValidationPipe } from '../../common/presentation/pipe/validation.pipe.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { createApiDocument } from '../../swagger.js';
import { MerchantRole } from '../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../merchant/domain/repository/merchant.repository.js';
import { AppModule } from '../../app.module.js';

it('scopes ledger and gateway access to the authenticated merchant membership', async () => {
  const merchantId = '550e8400-e29b-41d4-a716-446655440000';
  const id = '550e8400-e29b-41d4-a716-446655440001';
  const base = '/merchants/' + merchantId;
  const providers = base + '/providers';
  const accounts = base + '/ledger/accounts';
  const entries = base + '/ledger/entries';
  const key = 'test-only';
  const getMemberRole = vi.fn().mockResolvedValue(null);
  const MerchantProvider = {
    where: vi.fn().mockReturnThis(),
    first: vi.fn(),
    forUpdate: vi.fn().mockReturnThis(),
    update: vi.fn().mockResolvedValue({ isActive: true }),
    create: vi.fn().mockResolvedValue({ id }),
  };
  const LedgerAccount = { create: vi.fn().mockResolvedValue({ id }) };
  const LedgerEntry = {
    where: vi.fn().mockReturnThis(),
    aggregate: vi.fn().mockResolvedValue({ total: 3 }),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn().mockResolvedValue([{ amount: '12.30' }]),
  };
  const orm = {
    public: {
      AuditLog: { create: vi.fn() },
      MerchantProvider,
      LedgerAccount,
      LedgerEntry,
    },
  };
  const db = { orm, transaction: vi.fn(async (callback) => callback({ orm })) };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(MailService)
    .useValue({})
    .overrideProvider(SessionAccess)
    .useValue({ valid: async () => true })
    .overrideProvider(PrismaService)
    .useValue({ db })
    .overrideProvider(MerchantRepository)
    .useValue({ getMemberRole })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  try {
    await app.init();
    const paths = createApiDocument(app).paths;
    for (const path of [
      'providers',
      'ledger/accounts',
      'ledger/journals',
      'ledger/entries',
    ])
      expect(paths['/merchants/{merchantId}/' + path]?.get).toBeDefined();
    const api = request(app.getHttpServer());
    const auth =
      'Bearer ' +
      new JwtService({ secret: key }).sign({ sub: 'caller', role: 'OWNER' });
    await api.get(entries).expect(401);
    await api.get(providers).set('Authorization', auth).expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.FINANCE);
    await api
      .post(providers)
      .set('Authorization', auth)
      .send({ provider: 'paystack' })
      .expect(403);
    const data = {
      name: 'Cash',
      code: '1000',
      type: 'ASSET',
      merchantProviderId: id,
    };
    await api.post(accounts).set('Authorization', auth).send(data).expect(403);
    const result = await api
      .get(entries)
      .set('Authorization', auth)
      .query({ ledgerAccountId: id, page: 2, limit: 2 })
      .expect(200);
    expect(result.body.pagination.total).toBe(3);
    expect(LedgerEntry.where).toHaveBeenCalledWith({ merchantId });
    expect(LedgerEntry.where).toHaveBeenCalledWith({ ledgerAccountId: id });
    expect(LedgerEntry.offset).toHaveBeenCalledWith(2);
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    await api
      .post(providers)
      .set('Authorization', auth)
      .send({ provider: 'paystack', isVerified: true })
      .expect(400);
    await api
      .post(providers)
      .set('Authorization', auth)
      .send({ provider: 'paystack' })
      .expect(201);
    expect(MerchantProvider.create).toHaveBeenCalledWith({
      merchantId,
      provider: 'paystack',
    });
    await api.post(accounts).set('Authorization', auth).send(data).expect(404);
    expect(MerchantProvider.where).toHaveBeenCalledWith({ merchantId, id });
    expect(LedgerAccount.create).not.toHaveBeenCalled();
    MerchantProvider.first.mockResolvedValue({ isVerified: false });
    await api
      .patch(providers + '/' + id)
      .set('Authorization', auth)
      .send({ isActive: true })
      .expect(409);
    expect(MerchantProvider.update).not.toHaveBeenCalled();
    MerchantProvider.first.mockResolvedValue({ isVerified: true });
    await api
      .patch(providers + '/' + id)
      .set('Authorization', auth)
      .send({ isActive: true })
      .expect(200);
    await api.post(accounts).set('Authorization', auth).send(data).expect(201);
    expect(LedgerAccount.create).toHaveBeenCalledWith({
      ...data,
      merchantId,
      currency: 'NGN',
    });
  } finally {
    await app.close();
  }
});
