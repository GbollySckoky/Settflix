import { Injectable, NotFoundException } from '@nestjs/common';
import { UserRepository } from '../../../auth/domain/repositories/user.repository.js';
import type { CreateMerchant } from '../../domain/entities/merchant.entity.js';
import { MerchantRepository } from '../../domain/repository/merchant.repository.js';

@Injectable()
export class CreateMerchantUseCase {
  constructor(
    private readonly merchantRepository: MerchantRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(dto: CreateMerchant) {
    const { businessName, website, country, createdById } = dto;
    if (!(await this.userRepository.existsById(createdById))) {
      throw new NotFoundException('Merchant creator not found');
    }

    return this.merchantRepository.createMerchant({
      businessName,
      website,
      country,
      createdById,
    });
  }
}
