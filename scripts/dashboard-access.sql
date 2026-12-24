-- Requires the current User, PlatformAdmin, and MerchantProvider base tables.
BEGIN;
ALTER TABLE public."User"
 ADD COLUMN "isSuspended" boolean NOT NULL DEFAULT false,
 ADD COLUMN "sessionsRevokedAt" timestamptz(3),
 ADD COLUMN "resetHash" text,
 ADD COLUMN "resetExpiresAt" timestamptz(3);
ALTER TABLE public."PlatformAdmin"
 ADD COLUMN "resetHash" text,
 ADD COLUMN "resetExpiresAt" timestamptz(3);
ALTER TABLE public."MerchantProvider" ADD COLUMN priority integer NOT NULL DEFAULT 100;
COMMIT;
