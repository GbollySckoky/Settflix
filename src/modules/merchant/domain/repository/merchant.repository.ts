import type { CreateMerchant } from '../entities/merchant.entity.js';
import { MerchantMemberInterface } from '../../presentation/interface/merchant-member.interface.js';
import { MerchantInterface } from '../../presentation/interface/merchant.interface.js';

export abstract class MerchantRepository {
  abstract createMerchant(
    data: CreateMerchant,
  ): Promise<Pick<MerchantInterface, 'id' | 'businessName'>>;
  abstract findMerchantById(id: string): Promise<MerchantInterface | null>;
  abstract findMerchantByBusinessName(
    businessName: string,
  ): Promise<MerchantInterface | null>;
  abstract createMerchantMember(
    data: Omit<MerchantMemberInterface, 'id'>,
  ): Promise<Pick<MerchantMemberInterface, 'id' | 'userId'>>;
  abstract GetMerchantMembers(
    merchantId: string,
  ): Promise<MerchantMemberInterface[]>;
  abstract findMerchantMemberById(
    id: string,
  ): Promise<MerchantMemberInterface | null>;
}
