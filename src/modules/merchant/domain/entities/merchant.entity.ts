import { MerchantInvitationInterface } from '../../presentation/interface/merchant-member.interface.js';
import { MerchantInterface } from '../../presentation/interface/merchant.interface.js';

export type CreateMerchant = Omit<MerchantInterface, 'id'>;
export type GetMerchant = Pick<
  MerchantInterface,
  'id' | 'businessName' | 'website' | 'country' | 'createdById'
>;
export type InviteMerchantMember = Omit<
  MerchantInvitationInterface,
  'id' | 'merchantId' | 'invitedById'
>;
export type GetMerchantMember = Pick<
  MerchantInvitationInterface,
  | 'id'
  | 'merchantId'
  | 'invitedById'
  | 'email'
  | 'role'
  | 'firstName'
  | 'lastName'
  | 'status'
>;
export const invitationRoles = [
  'ADMIN',
  'DEVELOPER',
  'FINANCE',
  'VIEWER',
] as const;
export type InvitationRole = (typeof invitationRoles)[number];
export type NewInvitation = {
  merchantId: string;
  invitedById: string;
  email: string;
  firstName: string;
  lastName: string;
  role: InvitationRole;
  tokenHash: string;
  expiresAt: Date;
};
