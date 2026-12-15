import { MerchantRole } from "../../domain/enum/merchant.role.js";
import { MerchantStatus } from "../../domain/enum/merchant.status.js";

export interface MerchantMemberInterface {
  id: string;
  merchantId: string;
  userId: string;
  role: MerchantRole;
}

export interface MerchantInvitationInterface {
  id: string;
  merchantId: string;
  invitedById: string;
  email: string;
  role: MerchantRole;
  firstName: string;
  lastName: string;
  status: MerchantStatus;
  passwordHash: string;
}