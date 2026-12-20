-- Apply once after public."User" exists. No staff access is granted by this script.
CREATE TABLE public."PlatformAdmin" (
  "id" text PRIMARY KEY,
  "firstName" text NOT NULL,
  "lastName" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "passwordHash" text,
  "emailVerified" boolean NOT NULL DEFAULT false,
  "role" text NOT NULL CONSTRAINT "PlatformAdmin_role_check_03dba34f"
    CHECK ("role" IN ('SUPER_ADMIN','ADMIN','FINANCE','SUPPORT')),
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL
);
