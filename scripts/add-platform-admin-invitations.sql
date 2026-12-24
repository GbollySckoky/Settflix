BEGIN;
CREATE TABLE public."PlatformAdminInvitation" (
  id text PRIMARY KEY,
  "invitedById" text NOT NULL REFERENCES public."PlatformAdmin"(id),
  email text NOT NULL,
  "firstName" text NOT NULL,
  "lastName" text NOT NULL,
  role text NOT NULL CONSTRAINT "PlatformAdminInvitation_role_check_03dba34f"
    CHECK (role IN ('SUPER_ADMIN','ADMIN','FINANCE','SUPPORT')),
  "tokenHash" text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'PENDING' CONSTRAINT "PlatformAdminInvitation_status_check_53f670cc"
    CHECK (status IN ('PENDING','ACCEPTED','EXPIRED','REVOKED')),
  "expiresAt" timestamptz(3) NOT NULL,
  "acceptedAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX "PlatformAdminInvitation_email_idx_46df9cad" ON public."PlatformAdminInvitation"(email);
CREATE INDEX "PlatformAdminInvitation_invitedById_idx_61689f37" ON public."PlatformAdminInvitation"("invitedById");
COMMIT;
