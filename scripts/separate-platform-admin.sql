-- One-time upgrade for the old PlatformAdmin.userId schema only.
-- Pause staff traffic. Existing staff must initialize independent passwords.
BEGIN;
ALTER TABLE public."PlatformAdmin"
  ADD COLUMN email text,
  ADD COLUMN "firstName" text,
  ADD COLUMN "lastName" text,
  ADD COLUMN "passwordHash" text,
  ADD COLUMN "emailVerified" boolean NOT NULL DEFAULT false;

UPDATE public."PlatformAdmin" a
SET email=lower(u.email), "firstName"=u."firstName", "lastName"=u."lastName",
    "emailVerified"=u."emailVerified", "updatedAt"=now()
FROM public."User" u WHERE u.id=a."userId";

ALTER TABLE public."PlatformAdmin"
  ALTER COLUMN email SET NOT NULL,
  ADD UNIQUE (email),
  ALTER COLUMN "firstName" SET NOT NULL,
  ALTER COLUMN "lastName" SET NOT NULL;

DO $upgrade$
DECLARE fk text;
BEGIN
 IF to_regclass('public."PlatformAdminInvitation"') IS NOT NULL THEN
   SELECT conname INTO STRICT fk FROM pg_constraint
   WHERE conrelid='public."PlatformAdminInvitation"'::regclass
     AND contype='f' AND confrelid='public."User"'::regclass;
   EXECUTE format('ALTER TABLE public."PlatformAdminInvitation" DROP CONSTRAINT %I',fk);
   UPDATE public."PlatformAdminInvitation" i SET "invitedById"=a.id
   FROM public."PlatformAdmin" a WHERE i."invitedById"=a."userId";
   UPDATE public."PlatformAdminInvitation" SET status='REVOKED' WHERE status='PENDING';
   ALTER TABLE public."PlatformAdminInvitation" ADD FOREIGN KEY ("invitedById")
     REFERENCES public."PlatformAdmin"(id);
 END IF;
END
$upgrade$;
ALTER TABLE public."PlatformAdmin" DROP COLUMN "userId";
COMMIT;
