import { NotFoundException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { PrismaMerchantProviderRepository } from './prisma-merchant-provider.repository.js';

function setup() {
  const model = {
    where: vi.fn().mockReturnThis(),
    first: vi.fn(),
    orderBy: vi.fn().mockReturnThis(),
    all: vi.fn(),
    update: vi.fn(),
  };
  const repo = new PrismaMerchantProviderRepository({
    db: {
      orm: { public: { MerchantProvider: model } },
      transaction: vi.fn(async (fn) =>
        fn({
          orm: {
            public: { MerchantProvider: model, AuditLog: { create: vi.fn() } },
          },
        }),
      ),
    },
  } as unknown as PrismaService);
  return { model, repo };
}

it('scopes single lookups by merchant and returns null for a missing gateway', async () => {
  const { model, repo } = setup();
  const row = { merchantId: 'm', id: 'p', provider: 'paystack' };
  model.first.mockResolvedValueOnce(row);
  expect(await repo.findById('m', 'p')).toEqual(row);
  expect(model.where).toHaveBeenCalledWith({ merchantId: 'm', id: 'p' });
  expect(await repo.findByProvider('other', 'paystack')).toBeNull();
  expect(model.where).toHaveBeenCalledWith({
    merchantId: 'other',
    provider: 'paystack',
  });
});
it('lists only verified active gateways for checkout', async () => {
  const { model, repo } = setup();
  model.all.mockResolvedValue([]);
  expect(await repo.listActive('m')).toEqual([]);
  expect(model.where).toHaveBeenCalledWith({
    merchantId: 'm',
    isActive: true,
    isVerified: true,
  });
});
it('disables a provider when verification is revoked and never activates on verification', async () => {
  const { model, repo } = setup();
  model.update.mockResolvedValueOnce({ isVerified: false, isActive: false });
  await repo.setVerified('m', 'p', false);
  expect(model.where).toHaveBeenCalledWith({ merchantId: 'm', id: 'p' });
  expect(model.update).toHaveBeenCalledWith({
    isVerified: false,
    isActive: false,
  });
  await expect(repo.setVerified('other', 'p', true)).rejects.toThrow(
    NotFoundException,
  );
  expect(model.update).toHaveBeenLastCalledWith({ isVerified: true });
});
