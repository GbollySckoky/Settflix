-- Requires the existing Merchant and Payment tables with the merchantId/id unique key.

BEGIN;

CREATE TABLE public."Reconciliation" (
  "attemptReference" text,
  "attemptStatus" text,
  "checkedById" text NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "expectedAmount" numeric(10, 2) NOT NULL,
  "expectedCurrency" text NOT NULL,
  "gateway" text NOT NULL,
  "gatewayAmount" numeric(16, 2),
  "gatewayCurrency" text,
  "gatewayStatus" text,
  "id" text NOT NULL,
  "merchantId" text NOT NULL,
  "outcome" text NOT NULL,
  "paymentId" text NOT NULL,
  "paymentStatus" text NOT NULL,
  "reason" text NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("merchantId", "paymentId", "id"),
  CONSTRAINT "Reconciliation_attemptStatus_check_d7ff2065" CHECK ("attemptStatus" IN ('initiated', 'pending', 'ongoing', 'processing', 'queued', 'success', 'failed', 'declined', 'abandoned', 'reversed', 'unknown')),
  CONSTRAINT "Reconciliation_expectedCurrency_check_e30a95c1" CHECK ("expectedCurrency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')),
  CONSTRAINT "Reconciliation_gateway_check_d8484d3f" CHECK ("gateway" IN ('paystack', 'flutterwave', 'monnify')),
  CONSTRAINT "Reconciliation_outcome_check_ae16aa17" CHECK ("outcome" IN ('matched', 'mismatch', 'pending', 'unavailable', 'missing_attempt')),
  CONSTRAINT "Reconciliation_paymentStatus_check_ec2aa816" CHECK ("paymentStatus" IN ('created', 'pending', 'processing', 'success', 'failed', 'cancelled', 'expired', 'reversed')),
  FOREIGN KEY ("merchantId", "paymentId") REFERENCES public."Payment"("merchantId", "id") ON DELETE RESTRICT
);

CREATE INDEX "Reconciliation_merchantId_outcome_createdAt_idx_f5b4bb62" ON public."Reconciliation" ("merchantId", "outcome", "createdAt");

CREATE INDEX "Reconciliation_merchantId_paymentId_createdAt_idx_35e587f8" ON public."Reconciliation" ("merchantId", "paymentId", "createdAt");

CREATE INDEX "Reconciliation_merchantId_paymentId_idx_3cd9d541" ON public."Reconciliation" ("merchantId", "paymentId");

CREATE TABLE public."Settlement" (
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "createdById" text NOT NULL,
  "currency" text NOT NULL,
  "feeAmount" numeric(16, 2) NOT NULL,
  "gateway" text NOT NULL,
  "grossAmount" numeric(16, 2) NOT NULL,
  "id" text NOT NULL,
  "merchantId" text NOT NULL,
  "netAmount" numeric(16, 2) NOT NULL,
  "receivedAmount" numeric(16, 2),
  "reference" text NOT NULL,
  "reportedAt" timestamptz(3),
  "reportedById" text,
  "status" text NOT NULL DEFAULT 'pending',
  PRIMARY KEY ("id"),
  UNIQUE ("merchantId", "id"),
  UNIQUE ("merchantId", "reference"),
  CONSTRAINT "Settlement_currency_check_b264fd08" CHECK ("currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')),
  CONSTRAINT "Settlement_gateway_check_d8484d3f" CHECK ("gateway" IN ('paystack', 'flutterwave', 'monnify')),
  CONSTRAINT "Settlement_status_check_5540db45" CHECK ("status" IN ('pending', 'reported_received', 'discrepancy')),
  FOREIGN KEY ("merchantId") REFERENCES public."Merchant"("id") ON DELETE RESTRICT
);

CREATE INDEX "Settlement_merchantId_createdAt_idx_f2cf7716" ON public."Settlement" ("merchantId", "createdAt");

CREATE INDEX "Settlement_merchantId_idx_ee13c67b" ON public."Settlement" ("merchantId");

CREATE TABLE public."SettlementItem" (
  "amount" numeric(10, 2) NOT NULL,
  "id" text NOT NULL,
  "merchantId" text NOT NULL,
  "paymentId" text NOT NULL,
  "reconciliationId" text NOT NULL,
  "settlementId" text NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("merchantId", "paymentId"),
  FOREIGN KEY ("merchantId", "paymentId", "reconciliationId") REFERENCES public."Reconciliation"("merchantId", "paymentId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("merchantId", "settlementId") REFERENCES public."Settlement"("merchantId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("merchantId", "paymentId") REFERENCES public."Payment"("merchantId", "id") ON DELETE RESTRICT
);

CREATE INDEX "SettlementItem_merchantId_paymentId_reconciliationId_i_7e764d6f" ON public."SettlementItem" ("merchantId", "paymentId", "reconciliationId");

CREATE INDEX "SettlementItem_merchantId_settlementId_idx_1a4a89fe" ON public."SettlementItem" ("merchantId", "settlementId");

COMMIT;
