import { ConfigService } from '@nestjs/config';
import { AuthCryptoService } from '../../infrastructure/services/auth-crypto.service.js';
import { JwtTokenService } from '../../infrastructure/services/jwt-token.service.js';
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository.js';
import { expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { VerifyEmailUseCase } from './verify-email.use-case.js';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { JwtService } from '@nestjs/jwt';

it.each(['', 'hmac-sha256:'])(
  'checks verification codes with prefix "%s"',
  async (prefix) => {
    const email = 'test@example.com';
    const digest = createHmac('sha256', 'test')
      .update(email + '1234')
      .digest('hex');
    const update = vi.fn();
    const query = {
      select: vi.fn().mockReturnThis(),
      first: async () => ({
        id: 'user-1',
        email,
        verificationCode: prefix + digest,
        verificationCodeExpiresAt: new Date(Date.now() + 60000),
        verificationAttempts: 0,
      }),
      where: vi.fn().mockReturnThis(),
      updateAndCount: vi.fn().mockResolvedValue(1),
      update,
    };
    const prisma = {
      db: {
        orm: {
          public: { User: { whereUnique: () => query, where: () => query } },
        },
      },
    };
    const jwt = new JwtService({ secret: 'test' });
    const service = new VerifyEmailUseCase(
      new PrismaUserRepository(prisma as unknown as PrismaService),
      new AuthCryptoService(new ConfigService({ JWT_SECRET_KEY: 'test' })),
      new JwtTokenService(jwt),
    );
    const result = await service.execute(email, '1234');
    expect(jwt.verify(result.access_token)).toMatchObject({ email });
    expect(update).not.toHaveBeenCalled();
    await expect(service.execute(email, '5678')).rejects.toThrow(
      'Invalid verification code',
    );
    expect(update).toHaveBeenCalledWith({ verificationAttempts: 1 });
  },
);
