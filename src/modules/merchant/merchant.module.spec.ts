import { ServiceUnavailableException } from '@nestjs/common';
import { SessionAccess } from '../auth/application/session-access.js';
import { DashboardStore } from '../../infrastructure/database/dashboard-store.js';
import { MerchantRole } from './domain/enum/merchant.role.js';
import { Page } from '../../common/pagination.js';
import { ResponseInterceptor } from '../../common/presentation/interceptor/response.interceptor.js';
import { MailService } from '../../infrastructure/mail/mail.service.js';
import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { MerchantRepository } from './domain/repository/merchant.repository.js';
import { CustomValidationPipe } from '../../common/presentation/pipe/validation.pipe.js';

it('authenticates merchant requests, paginates lists and binds invitations to the caller', async () => {
  const findForUser = vi
    .fn()
    .mockResolvedValue(new Page([{ id: 'm1' }], 11, { page: 2, limit: 10 }));
  const GetMerchantMembers = vi
    .fn()
    .mockResolvedValue(new Page([], 0, { page: 1, limit: 20 }));
  const invite = vi.fn().mockResolvedValue({ id: 'i1' });
  const send = vi.fn();
  const revokePending = vi.fn();
  const key = 'test-only';
  const dashboard = {
    profile: vi.fn(),
    member: vi.fn(),
    invitations: vi.fn(),
    revoke: vi.fn(),
    metrics: vi.fn(),
    attempts: vi.fn(),
  };
  const getMemberRole = vi.fn();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DashboardStore)
    .useValue(dashboard)
    .overrideProvider(SessionAccess)
    .useValue({ valid: async () => true })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(MailService)
    .useValue({ deliverMessage: send })
    .overrideProvider(MerchantRepository)
    .useValue({
      getMemberRole,
      invite,
      revokePending,
      findForUser,
      GetMerchantMembers,
      isMember: async () => true,
      findMerchantById: async () => ({ businessName: 'Demo <Store>' }),
    })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalPipes(new CustomValidationPipe());
  try {
    await app.init();
    const server = request(app.getHttpServer());
    const token = new JwtService({ secret: key }).sign({
      sub: 'u1',
      email: 'sam@example.com',
    });
    const get = (path: string) =>
      server.get(path).set('Authorization', 'Bearer ' + token);
    await get('/merchants?page=2&limit=10').expect(200, {
      success: true,
      data: [{ id: 'm1' }],
      pagination: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });
    expect(findForUser).toHaveBeenCalledWith('u1', { page: 2, limit: 10 });
    await get('/merchants/m1/members').expect(200, {
      success: true,
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    expect(GetMerchantMembers).toHaveBeenCalledWith('m1', {
      page: 1,
      limit: 20,
    });
    await get('/merchants?limit=101').expect(400);
    await get('/merchants/m1/members?page=0').expect(400);
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const base = '/merchants/' + id;
    await get(base + '/me').expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.VIEWER);
    await get(base + '/analytics').expect(403);
    getMemberRole.mockResolvedValue(MerchantRole.FINANCE);
    await get(base + '/invitations').expect(403);
    await get(base + '/payment-attempts?merchantId=' + id).expect(400);
    await get(base + '/payments/' + id + '/attempts').expect(200);
    expect(dashboard.attempts).toHaveBeenCalledWith(
      expect.objectContaining({ merchantId: id }),
      id,
    );
    getMemberRole.mockResolvedValue(MerchantRole.OWNER);
    await get(base + '/me').expect(200);
    await get(base + '/invitations').expect(200);
    await get(base + '/analytics').expect(200);
    await server
      .patch(base)
      .set('Authorization', 'Bearer ' + token)
      .send({ status: 'ACTIVE' })
      .expect(400);
    await server
      .patch(base)
      .set('Authorization', 'Bearer ' + token)
      .send({ businessName: 'Market' })
      .expect(200);
    await server
      .patch(base + '/members/' + id + '/role')
      .set('Authorization', 'Bearer ' + token)
      .send({ role: 'OWNER' })
      .expect(400);
    await server
      .patch(base + '/members/' + id + '/role')
      .set('Authorization', 'Bearer ' + token)
      .send({ role: 'ADMIN' })
      .expect(200);
    expect(dashboard.member).toHaveBeenCalledWith('u1', id, id, 'ADMIN');
    const path = '/merchants/m1/invite';
    const body = {
      email: 'new@example.com',
      firstName: 'New',
      lastName: 'User',
      role: 'VIEWER',
    };
    await server.post(path).send(body).expect(401);
    const post = () =>
      server.post(path).set('Authorization', 'Bearer ' + token);
    await post()
      .send({ ...body, role: 'OWNER' })
      .expect(400);
    await post()
      .send({ ...body, invitedById: 'u2' })
      .expect(400);
    await post()
      .send(body)
      .expect(201, { success: true, data: { id: 'i1' } });
    expect(invite).toHaveBeenCalledTimes(1);
    expect(invite).toHaveBeenCalledWith(
      expect.objectContaining({
        invitedById: 'u1',
        merchantId: 'm1',
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(send).toHaveBeenCalledOnce();
    const [message, idempotencyKey] = send.mock.calls[0];
    expect(idempotencyKey).toBe('merchant-invite-i1');
    expect(message.email).toBe(body.email);
    const rawToken = message.text.match(/^[a-f0-9]{64}$/m)?.[0];
    expect(message.html).toContain(rawToken);
    expect(message.html).toContain('Join Demo &lt;Store&gt; on Settlix');
    expect(message.text).toContain('Your role: Viewer');
    expect(invite.mock.calls[0][0].tokenHash).toBe(
      createHash('sha256').update(rawToken).digest('hex'),
    );
    expect(revokePending).not.toHaveBeenCalled();

    send.mockRejectedValueOnce(new ServiceUnavailableException());
    await post().send(body).expect(503);
    expect(revokePending).toHaveBeenCalledExactlyOnceWith(
      invite.mock.calls[1][0].tokenHash,
    );
  } finally {
    await app.close();
  }
});
