import { it, vi, expect } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { PrismaUserRepository } from './prisma-user.repository.js';

const input = {
  email: 'new@example.com',
  firstName: 'Sam',
  lastName: 'Lee',
  verificationCode: 'digest',
  passwordHash: 'hash',
  verificationAttempts: 0,
  verificationCodeExpiresAt: new Date(),
};
function setup(email: string) {
  const create = vi.fn().mockResolvedValue(input);
  const MerchantInvitation = {
    whereUnique: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    first: vi
      .fn()
      .mockResolvedValue({
        email,
        status: 'PENDING',
        role: 'ADMIN',
        expiresAt: new Date(Date.now() + 60000),
      }),
  };
  const tx = { orm: { public: { User: { create }, MerchantInvitation } } };
  const db = { transaction: vi.fn(async (callback) => callback(tx)) };
  return {
    create,
    repo: new PrismaUserRepository({ db } as unknown as PrismaService),
  };
}
it.each([undefined, 'invitation-hash'])(
  'sets first merchant eligibility for signup with token hash %s',
  async (hash) => {
    const { repo, create } = setup(input.email);
    await repo.create(input, hash);
    expect(create).toHaveBeenCalledWith({
      ...input,
      firstMerchantEligible: !hash,
    });
  },
);
it('rejects registration with another recipient’s token', async () => {
  const { repo, create } = setup('other@example.com');
  await expect(repo.create(input, 'digest')).rejects.toThrow('Invalid');
  expect(create).not.toHaveBeenCalled();
});
