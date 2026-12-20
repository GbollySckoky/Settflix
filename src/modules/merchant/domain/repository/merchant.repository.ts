import type { Page, Pagination } from '../../../../common/pagination.js';
import type {
  CreateMerchant,
  NewInvitation,
} from '../entities/merchant.entity.js';
import { MerchantMemberInterface } from '../../presentation/interface/merchant-member.interface.js';
import { MerchantInterface } from '../../presentation/interface/merchant.interface.js';

export abstract class MerchantRepository {
  abstract canAcceptPayments(id: string): Promise<boolean>;
  abstract invite(
    data: NewInvitation,
  ): Promise<{ id: string; expiresAt: Date }>;
  abstract revokePending(tokenHash: string): Promise<void>;
  abstract accept(
    userId: string,
    tokenHash: string,
  ): Promise<{ merchantId: string; role: string }>;
  abstract findForUser(
    userId: string,
    pagination?: Pagination,
  ): Promise<Page<MerchantInterface>>;
  abstract getMemberRole(
    userId: string,
    merchantId: string,
  ): Promise<MerchantMemberInterface['role'] | null>;
  abstract isMember(userId: string, merchantId: string): Promise<boolean>;
  abstract createMerchant(
    data: CreateMerchant,
  ): Promise<Pick<MerchantInterface, 'id' | 'businessName'>>;
  abstract findMerchant(
    pagination?: Pagination,
  ): Promise<Page<MerchantInterface>>;
  abstract findMerchantById(id: string): Promise<MerchantInterface | null>;
  abstract findMerchantByBusinessName(
    businessName: string,
  ): Promise<MerchantInterface | null>;
  abstract createMerchantMember(
    data: Omit<MerchantMemberInterface, 'id'>,
  ): Promise<Pick<MerchantMemberInterface, 'id' | 'userId'>>;
  abstract GetMerchantMembers(
    merchantId: string,
    pagination?: Pagination,
  ): Promise<Page<MerchantMemberInterface>>;
  abstract findMerchantMemberById(
    id: string,
  ): Promise<MerchantMemberInterface | null>;
}
