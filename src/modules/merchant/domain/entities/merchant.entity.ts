import { MerchantInvitationInterface } from "../../presentation/interface/merchant-member.interface.js";
import { MerchantInterface } from "../../presentation/interface/merchant.interface.js";

export type CreateMerchant = Omit<MerchantInterface, 'id'>;
export type GetMerchant = Pick<MerchantInterface, 'id' | 'businessName' | 'website' | 'country' | 'createdById'>;
export type InviteMerchantMember = Omit<MerchantInvitationInterface, 'id' | 'merchantId' | 'invitedById'>;
export type GetMerchantMember = Pick<MerchantInvitationInterface, 'id' | 'merchantId' | 'invitedById' | 'email' | 'role' | 'firstName' | 'lastName' | 'status'>;