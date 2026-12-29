-- Additive schema for API keys, persistent checkout, routing rules,
-- webhook event delivery, and batch reconciliation. Requires core merchant,
-- payment, provider, ledger, and reconciliation tables.
BEGIN;

ALTER TABLE public."LedgerEntry" ALTER COLUMN "amount" TYPE numeric(16,2);

CREATE TABLE public."RoutingRule" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "name" text NOT NULL,
  "strategy" text NOT NULL DEFAULT 'AUTOMATIC' CHECK ("strategy" IN ('AUTOMATIC','MANUAL','HYBRID')),
  "gateway" text CHECK ("gateway" IS NULL OR "gateway" IN ('paystack','flutterwave','monnify')),
  "currency" text CHECK ("currency" IS NULL OR "currency" IN ('NGN','USD','GHS','ZAR','KES','XOF')),
  "method" text CHECK ("method" IS NULL OR "method" IN ('card','bank','applePay','ussd','mobileMoney','bankTransfer')),
  "priority" integer NOT NULL DEFAULT 100 CHECK ("priority" BETWEEN 1 AND 1000),
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE ("merchantId", "name")
);
CREATE INDEX "RoutingRule_merchant_active_priority_idx" ON public."RoutingRule" ("merchantId", "isActive", "priority");

CREATE TABLE public."CheckoutSession" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "createdById" text NOT NULL,
  "reference" text NOT NULL,
  "idempotencyKey" text NOT NULL,
  "amount" numeric(10,2) NOT NULL,
  "currency" text NOT NULL CHECK ("currency" IN ('NGN','USD','GHS','ZAR','KES','XOF')),
  "metadata" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','completed','cancelled')),
  "expiresAt" timestamptz(3) NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE ("merchantId", "idempotencyKey")
);
CREATE INDEX "CheckoutSession_merchant_expires_idx" ON public."CheckoutSession" ("merchantId", "expiresAt");

CREATE TABLE public."MerchantWebhookEndpoint" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "url" text NOT NULL,
  "secretEncrypted" text NOT NULL,
  "isActive" boolean NOT NULL DEFAULT true,
  "events" jsonb NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE ("merchantId", "id")
);
CREATE INDEX "MerchantWebhookEndpoint_merchant_active_idx" ON public."MerchantWebhookEndpoint" ("merchantId", "isActive");

CREATE TABLE public."WebhookEvent" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "direction" text NOT NULL CHECK ("direction" IN ('INCOMING','OUTGOING')),
  "eventType" text NOT NULL,
  "gateway" text CHECK ("gateway" IS NULL OR "gateway" IN ('paystack','flutterwave','monnify')),
  "reference" text,
  "dedupeKey" text NOT NULL,
  "payload" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'RECEIVED' CHECK ("status" IN ('RECEIVED','PROCESSING','PROCESSED','FAILED')),
  "receivedAt" timestamptz(3) NOT NULL DEFAULT now(),
  "processedAt" timestamptz(3),
  UNIQUE ("merchantId", "dedupeKey"),
  UNIQUE ("merchantId", "id")
);
CREATE INDEX "WebhookEvent_merchant_direction_received_idx" ON public."WebhookEvent" ("merchantId", "direction", "receivedAt");
CREATE INDEX "WebhookEvent_merchant_status_received_idx" ON public."WebhookEvent" ("merchantId", "status", "receivedAt");

CREATE TABLE public."WebhookDelivery" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL,
  "webhookEventId" text NOT NULL,
  "endpointId" text NOT NULL,
  "status" text NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','DELIVERED','RETRYING','FAILED')),
  "attemptCount" integer NOT NULL DEFAULT 0 CHECK ("attemptCount" >= 0),
  "nextAttemptAt" timestamptz(3),
  "lastAttemptAt" timestamptz(3),
  "responseStatus" integer,
  "lastError" text,
  "deliveredAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE ("webhookEventId", "endpointId"),
  FOREIGN KEY ("merchantId", "webhookEventId") REFERENCES public."WebhookEvent"("merchantId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("merchantId", "endpointId") REFERENCES public."MerchantWebhookEndpoint"("merchantId", "id") ON DELETE RESTRICT
);
CREATE INDEX "WebhookDelivery_due_idx" ON public."WebhookDelivery" ("merchantId", "status", "nextAttemptAt");

CREATE TABLE public."ReconciliationRun" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL REFERENCES public."Merchant"("id") ON DELETE RESTRICT,
  "createdById" text NOT NULL,
  "status" text NOT NULL DEFAULT 'RUNNING' CHECK ("status" IN ('RUNNING','COMPLETED','COMPLETED_WITH_ISSUES','FAILED')),
  "totalItems" integer NOT NULL DEFAULT 0,
  "matched" integer NOT NULL DEFAULT 0,
  "issues" integer NOT NULL DEFAULT 0,
  "startedAt" timestamptz(3) NOT NULL DEFAULT now(),
  "completedAt" timestamptz(3),
  UNIQUE ("merchantId", "id")
);
CREATE INDEX "ReconciliationRun_merchant_started_idx" ON public."ReconciliationRun" ("merchantId", "startedAt");
CREATE INDEX "ReconciliationRun_merchant_status_started_idx" ON public."ReconciliationRun" ("merchantId", "status", "startedAt");

CREATE TABLE public."ReconciliationItem" (
  "id" text PRIMARY KEY,
  "merchantId" text NOT NULL,
  "runId" text NOT NULL,
  "paymentId" text NOT NULL,
  "reconciliationId" text,
  "outcome" text NOT NULL CHECK ("outcome" IN ('matched','mismatch','pending','unavailable','missing_attempt')),
  "reason" text NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  FOREIGN KEY ("merchantId", "runId") REFERENCES public."ReconciliationRun"("merchantId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("merchantId", "paymentId") REFERENCES public."Payment"("merchantId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("merchantId", "paymentId", "reconciliationId") REFERENCES public."Reconciliation"("merchantId", "paymentId", "id") ON DELETE RESTRICT
);
CREATE INDEX "ReconciliationItem_merchant_run_idx" ON public."ReconciliationItem" ("merchantId", "runId");
CREATE INDEX "ReconciliationItem_merchant_outcome_created_idx" ON public."ReconciliationItem" ("merchantId", "outcome", "createdAt");

COMMIT;
