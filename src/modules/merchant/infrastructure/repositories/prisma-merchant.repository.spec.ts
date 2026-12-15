import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { MerchantRole } from '../../presentation/enum/merchant.role.js';
import { PrismaMerchantRepository } from './prisma-merchant.repository.js';

function setup() {
  const query = () => ({
    where: vi.fn().mockReturnThis(),
    whereUnique: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
    all: vi.fn(),
    create: vi.fn(),
  });
  const Merchant = query();
  const MerchantMember = query();
  const prisma = { db: { orm: { public: { Merchant, MerchantMember } } } };
  const repo = new PrismaMerchantRepository(prisma as unknown as PrismaService);
  return { repo, Merchant, MerchantMember };
}

it('uses a regular name filter and returns null for missing records', async () => {
  const { repo, Merchant } = setup();
  Merchant.first.mockResolvedValueOnce({ id: 'm1', businessName: 'Shop' });
  expect(await repo.findMerchantByBusinessName('Shop')).toMatchObject({
    id: 'm1',
  });
  expect(Merchant.where).toHaveBeenCalledWith({ businessName: 'Shop' });
  expect(await repo.findMerchantById('missing')).toBeNull();
  expect(await repo.findMerchantMemberById('missing')).toBeNull();
});

it('creates a merchant without supplying an id', async () => {
  const { repo, Merchant } = setup();
  const data = {
    businessName: 'Shop',
    country: 'NG',
    website: 'https://example.com',
    createdById: 'u1',
  };
  Merchant.create.mockResolvedValue({ ...data, id: 'm1' });
  expect(await repo.createMerchant(data)).toEqual({
    id: 'm1',
    businessName: 'Shop',
  });
  expect(Merchant.create).toHaveBeenCalledWith(data);
});

it.each(['OWNER', 'ADMIN', 'DEVELOPER', 'FINANCE', 'VIEWER'] as const)(
  'round trips the %s member role',
  async (role) => {
    const { repo, MerchantMember } = setup();
    const data = { merchantId: 'm1', userId: 'u1', role: MerchantRole[role] };
    const row = { ...data, id: 'member', role };
    MerchantMember.create.mockResolvedValue(row);
    MerchantMember.first.mockResolvedValue(row);
    MerchantMember.all.mockResolvedValue([row]);
    expect(await repo.createMerchantMember(data)).toEqual({
      id: 'member',
      userId: 'u1',
    });
    expect(MerchantMember.create).toHaveBeenCalledWith({ ...data, role });
    const expected = { ...data, id: 'member' };
    expect(await repo.findMerchantMemberById('member')).toEqual(expected);
    expect(await repo.GetMerchantMembers('m1')).toEqual([expected]);
    expect(MerchantMember.where).toHaveBeenCalledWith({ merchantId: 'm1' });
  },
);
