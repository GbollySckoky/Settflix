import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { AccountMailer } from '../../infrastructure/mail/account-mailer.js';
import { MerchantRepository } from './domain/repository/merchant.repository.js';
import { CustomValidationPipe } from '../../common/presentation/pipe/validation.pipe.js';

it('authenticates requests and binds invitations to the caller', async () => {
  const invite = vi.fn().mockResolvedValue({ id: 'i1' });
  const send = vi.fn();
  const key = 'test-only';
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(ConfigService)
    .useValue(new ConfigService({ JWT_SECRET_KEY: key }))
    .overrideProvider(AccountMailer)
    .useValue({ send })
    .overrideProvider(MerchantRepository)
    .useValue({ invite })
    .compile();
  const app = module.createNestApplication();
  app.useGlobalPipes(new CustomValidationPipe());
  try {
    await app.init();
    const server = request(app.getHttpServer());
    const token = new JwtService({ secret: key }).sign({
      sub: 'u1',
      email: 'sam@example.com',
    });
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
    await post().send(body).expect(201, { id: 'i1' });
    expect(invite).toHaveBeenCalledTimes(1);
    expect(invite).toHaveBeenCalledWith(
      expect.objectContaining({
        invitedById: 'u1',
        merchantId: 'm1',
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(send).toHaveBeenCalledOnce();
    const rawToken = send.mock.calls[0][2].split('\n').at(-1);
    expect(rawToken).toMatch(/^[a-f0-9]{64}$/);
    expect(invite.mock.calls[0][0].tokenHash).toBe(
      createHash('sha256').update(rawToken).digest('hex'),
    );
  } finally {
    await app.close();
  }
});
