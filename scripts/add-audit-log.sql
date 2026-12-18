-- Apply before deploying the audit writers. Existing Merchant IDs are text.
BEGIN;
CREATE TABLE public."AuditLog" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "actorType" text NOT NULL,
  "actorId" text,
  "action" text NOT NULL,
  "resourceId" text NOT NULL,
  "previous" text,
  "current" text,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX "AuditLog_merchantId_action_idx_a19eac91" ON public."AuditLog" ("merchantId","action");
CREATE INDEX "AuditLog_merchantId_actorId_idx_f0aae096" ON public."AuditLog" ("merchantId","actorId");
CREATE INDEX "AuditLog_merchantId_createdAt_id_idx_edbfdbfb" ON public."AuditLog" ("merchantId","createdAt","id");
CREATE INDEX "AuditLog_merchantId_idx_ee13c67b" ON public."AuditLog" ("merchantId");
CREATE INDEX "AuditLog_merchantId_resourceId_idx_8b881d23" ON public."AuditLog" ("merchantId","resourceId");

CREATE FUNCTION public.reject_audit_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE
ON public."AuditLog" FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_log_change();
COMMIT;
