import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { MerchantRole } from '../../domain/enum/merchant.role.js';
import { PrismaMerchantRepository } from './prisma-merchant.repository.js';

function setup() {
  const query = () => ({
    aggregate: vi.fn().mockResolvedValue({ total: 1 }),
    orderBy: vi.fn().mockReturnThis(),
    offset: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    forUpdate: vi.fn().mockReturnThis(),
    update: vi.fn(),
    updateAll: vi.fn(),
    where: vi.fn().mockReturnThis(),
    whereUnique: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    first: vi.fn(),
    all: vi.fn(),
    create: vi.fn(),
  });
  const Merchant = query();
  const MerchantMember = query();
  const User = query();
  const MerchantInvitation = query();
  const orm = {
    public: {
      AuditLog: { create: vi.fn() },
      User,
      Merchant,
      MerchantMember,
      MerchantInvitation,
    },
  };
  const prisma = { db: { orm, transaction: vi.fn(async (fn) => fn({ orm })) } };
  const repo = new PrismaMerchantRepository(prisma as unknown as PrismaService);
  return {
    repo,
    Merchant,
    MerchantMember,
    User,
    MerchantInvitation,
    audit: orm.public.AuditLog.create,
  };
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
  const { repo, Merchant, User, MerchantMember } = setup();
  User.first.mockResolvedValue({
    id: 'u1',
    emailVerified: true,
    firstMerchantEligible: true,
  });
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
  expect(MerchantMember.create).toHaveBeenCalledWith({
    merchantId: 'm1',
    userId: 'u1',
    role: 'OWNER',
  });
  expect(User.update).toHaveBeenCalledWith({ firstMerchantEligible: false });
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
    expect((await repo.GetMerchantMembers('m1')).data).toEqual([expected]);
    expect(MerchantMember.where).toHaveBeenCalledWith({ merchantId: 'm1' });
  },
);

const creator = {
  businessName: 'Shop',
  website: 'https://example.com',
  country: 'NG',
  createdById: 'u1',
};
const invitation = {
  merchantId: 'm1',
  invitedById: 'u1',
  email: 'new@example.com',
  firstName: 'New',
  lastName: 'User',
  role: 'ADMIN' as const,
  tokenHash: 'digest',
  expiresAt: new Date(Date.now() + 600000),
};
it('requires an existing owner when first-time creation is unavailable', async () => {
  const { repo, Merchant, User, MerchantMember } = setup();
  User.first.mockResolvedValue({
    id: 'u1',
    emailVerified: true,
    firstMerchantEligible: false,
  });
  await expect(repo.createMerchant(creator)).rejects.toThrow('ownership');
  expect(Merchant.create).not.toHaveBeenCalled();
  expect(MerchantMember.where).toHaveBeenCalledWith({
    userId: 'u1',
    role: 'OWNER',
  });
  MerchantMember.first.mockResolvedValue({ role: 'OWNER' });
  Merchant.create.mockResolvedValue({ id: 'm2', businessName: 'Shop' });
  await expect(repo.createMerchant(creator)).resolves.toMatchObject({
    id: 'm2',
  });
});

it('rejects unverified first-time creators', async () => {
  const { repo, User, Merchant } = setup();
  User.first.mockResolvedValue({
    emailVerified: false,
    firstMerchantEligible: true,
  });
  await expect(repo.createMerchant(creator)).rejects.toThrow('Verified');
  expect(Merchant.create).not.toHaveBeenCalled();
});

it('checks ownership against the target merchant before persisting an invitation', async () => {
  const { repo, MerchantMember, MerchantInvitation } = setup();
  await expect(repo.invite(invitation)).rejects.toThrow('owner');
  expect(MerchantMember.where).toHaveBeenCalledWith({
    merchantId: 'm1',
    userId: 'u1',
    role: 'OWNER',
  });
  expect(MerchantInvitation.create).not.toHaveBeenCalled();
  MerchantMember.first.mockResolvedValue({ role: 'OWNER' });
  MerchantInvitation.create.mockResolvedValue({
    id: 'i1',
    expiresAt: invitation.expiresAt,
  });
  await expect(repo.invite(invitation)).resolves.toMatchObject({ id: 'i1' });
  expect(MerchantInvitation.create).toHaveBeenCalledWith(invitation);
});

it.each([
  { status: 'ACCEPTED' },
  { status: 'REVOKED' },
  { expiresAt: new Date(0) },
  { email: 'other@example.com' },
  { role: 'OWNER' },
])('rejects unsafe invitation %o', async (patch) => {
  const { repo, User, MerchantInvitation, MerchantMember } = setup();
  User.first.mockResolvedValue({
    email: invitation.email,
    emailVerified: true,
  });
  MerchantInvitation.first.mockResolvedValue({
    ...invitation,
    status: 'PENDING',
    ...patch,
  });
  await expect(repo.accept('u2', 'digest')).rejects.toThrow();
  expect(MerchantMember.create).not.toHaveBeenCalled();
});

it('accepts the stored role and marks the invitation used', async () => {
  const { repo, User, MerchantInvitation, MerchantMember } = setup();
  User.first.mockResolvedValue({
    email: invitation.email,
    emailVerified: true,
  });
  MerchantInvitation.first.mockResolvedValue({
    ...invitation,
    id: 'i1',
    status: 'PENDING',
  });
  MerchantMember.first
    .mockResolvedValueOnce({ role: 'OWNER' })
    .mockResolvedValueOnce(null);
  await repo.accept('u2', 'digest');
  expect(MerchantMember.create).toHaveBeenCalledWith({
    merchantId: 'm1',
    userId: 'u2',
    role: 'ADMIN',
    merchantInvitationId: 'i1',
  });
  expect(MerchantInvitation.update).toHaveBeenCalledWith({
    status: 'ACCEPTED',
    acceptedAt: expect.any(Date),
  });
});

it('paginates memberships before looking up merchants and keeps the total on empty pages', async () => {
  const { repo, Merchant, MerchantMember } = setup();
  MerchantMember.aggregate.mockResolvedValue({ total: 3 });
  MerchantMember.all
    .mockResolvedValueOnce([{ merchantId: 'm3' }])
    .mockResolvedValueOnce([]);
  Merchant.all.mockResolvedValue([{ id: 'm3' }]);
  const result = await repo.findForUser('u1', { page: 2, limit: 2 });
  expect(MerchantMember.where).toHaveBeenCalledWith({ userId: 'u1' });
  expect(MerchantMember.offset).toHaveBeenCalledWith(2);
  expect(MerchantMember.limit).toHaveBeenCalledWith(2);
  expect(result.pagination).toEqual({
    page: 2,
    limit: 2,
    total: 3,
    totalPages: 2,
  });
  expect(result.data).toEqual([{ id: 'm3' }]);
  const empty = await repo.findForUser('u1', { page: 3, limit: 2 });
  expect(empty.data).toEqual([]);
  expect(empty.pagination.total).toBe(3);
  expect(Merchant.all).toHaveBeenCalledOnce();
});

it('pages members inside a single merchant', async () => {
  const { repo, MerchantMember } = setup();
  MerchantMember.all.mockResolvedValue([]);
  MerchantMember.aggregate.mockResolvedValue({ total: 0 });
  const result = await repo.GetMerchantMembers('m1', { page: 3, limit: 5 });
  expect(MerchantMember.where).toHaveBeenCalledWith({ merchantId: 'm1' });
  expect(MerchantMember.offset).toHaveBeenCalledWith(10);
  expect(MerchantMember.limit).toHaveBeenCalledWith(5);
  expect(result.pagination.totalPages).toBe(0);
});

it('writes the authenticated creator and merchant ID within the creation transaction', async () => {
  const { repo, Merchant, User, audit } = setup();
  User.first.mockResolvedValue({
    id: 'owner',
    emailVerified: true,
    firstMerchantEligible: true,
  });
  Merchant.create.mockResolvedValue({ id: 'm', businessName: 'Store' });
  const input = {
    createdById: 'owner',
    businessName: 'Store',
    website: 'https://example.com',
    country: 'NG',
  };
  await repo.createMerchant(input);
  expect(audit).toHaveBeenCalledExactlyOnceWith({
    action: 'merchant.created',
    actorType: 'user',
    actorId: 'owner',
    merchantId: 'm',
    resourceId: 'm',
    previous: null,
    current: null,
  });
  audit.mockRejectedValueOnce(new Error('audit unavailable'));
  await expect(repo.createMerchant(input)).rejects.toThrow('audit unavailable');
});
