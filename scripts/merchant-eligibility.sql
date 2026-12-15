-- Only for installations already using the User/Merchant/MerchantMember schema.
-- Existing users retain their memberships. Grant first-time eligibility only after review.
ALTER TABLE public."User" ADD COLUMN IF NOT EXISTS "firstMerchantEligible" boolean NOT NULL DEFAULT false;
