import { ConfigService } from '@nestjs/config';
import { AuthCryptoService } from '../../infrastructure/services/auth-crypto.service.js';
import { JwtTokenService } from '../../infrastructure/services/jwt-token.service.js';
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository.js';
import { expect, it, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcrypt';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { LoginUseCase } from './login.use-case.js';

it('signs the authenticated identity without granting a merchant role', async () => {
  const email = 'login@example.com';
  const passwordHash = await hash('test-password', 4);
  const query = {
    whereUnique: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: async () => ({
      id: 'user-1',
      email,
      passwordHash,
      emailVerified: true,
    }),
  };
  const prisma = {
    db: { orm: { public: { User: query } } },
  } as unknown as PrismaService;
  const jwt = new JwtService({ secret: 'test-only' });
  const login = new LoginUseCase(
    new PrismaUserRepository(prisma),
    new AuthCryptoService(new ConfigService()),
    new JwtTokenService(jwt),
  );

  const result = await login.execute({ email, passwordHash: 'test-password' });
  expect(jwt.verify(result.access_token)).toEqual({
    sub: 'user-1',
    email,
    iat: expect.any(Number),
    issuedAtMs: expect.any(Number),
  });
});
