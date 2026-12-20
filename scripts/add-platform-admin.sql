-- Apply once after public."User" exists. No staff access is granted by this script.
CREATE TABLE public."PlatformAdmin" (
  "id" text PRIMARY KEY,
  "userId" text NOT NULL UNIQUE REFERENCES public."User"("id"),
  "role" text NOT NULL CONSTRAINT "PlatformAdmin_role_check_03dba34f"
    CHECK ("role" IN ('SUPER_ADMIN','ADMIN','FINANCE','SUPPORT')),
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL
);

-- Bootstrap manually after confirming the staff member's verified user ID.
-- INSERT INTO public."PlatformAdmin" ("id","userId","role","updatedAt")
-- SELECT gen_random_uuid()::text, "id", 'SUPER_ADMIN', now()
-- FROM public."User" WHERE "id" = '<verified-staff-uuid>' AND "emailVerified";
