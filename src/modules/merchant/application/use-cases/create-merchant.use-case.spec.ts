import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { expect, it, vi } from 'vitest';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { UserRepository } from '../../../auth/domain/repositories/user.repository.js';
import { PrismaUserRepository } from '../../../auth/infrastructure/repositories/prisma-user.repository.js';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';
import { CreateMerchantUseCase } from './create-merchant.use-case.js';

it.each([true, false])(
  'checks the creator before saving (exists: %s)',
  async (exists) => {
    const input = {
      businessName: 'Shop',
      website: 'https://example.com',
      country: 'NG',
      createdById: 'u1',
    };
    const result = { id: 'm1', businessName: input.businessName };
    const createMerchant = vi.fn().mockResolvedValue(result);
    const User = {
      whereUnique: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      first: vi.fn().mockResolvedValue(exists ? { id: 'u1' } : null),
    };
    const module = await Test.createTestingModule({
      providers: [
        CreateMerchantUseCase,
        { provide: MerchantRepository, useValue: { createMerchant } },
        { provide: UserRepository, useClass: PrismaUserRepository },
        {
          provide: PrismaService,
          useValue: { db: { orm: { public: { User } } } },
        },
      ],
    }).compile();
    try {
      const operation = module.get(CreateMerchantUseCase).execute(input);
      if (exists) {
        await expect(operation).resolves.toEqual(result);
        expect(createMerchant).toHaveBeenCalledWith(input);
      } else {
        await expect(operation).rejects.toThrow(NotFoundException);
        expect(createMerchant).not.toHaveBeenCalled();
      }
      expect(User.whereUnique).toHaveBeenCalledWith({ id: input.createdById });
    } finally {
      await module.close();
    }
  },
);
