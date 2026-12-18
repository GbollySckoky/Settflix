BEGIN;

CREATE TABLE public."Refund" (
  "amount" numeric(10, 2) NOT NULL,
  "attemptReference" text NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "currency" text NOT NULL,
  "gateway" text NOT NULL,
  "id" text NOT NULL,
  "idempotencyKey" text NOT NULL,
  "merchantId" text NOT NULL,
  "paymentId" text NOT NULL,
  "providerRefundId" text,
  "reason" text NOT NULL,
  "requestedById" text NOT NULL,
  "status" text NOT NULL DEFAULT 'submitting',
  "transactionReference" text,
  "updatedAt" timestamptz(3) NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("gateway", "providerRefundId"),
  UNIQUE ("merchantId", "idempotencyKey"),
  CONSTRAINT "Refund_currency_check_b264fd08" CHECK ("currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')),
  CONSTRAINT "Refund_gateway_check_d8484d3f" CHECK ("gateway" IN ('paystack', 'flutterwave', 'monnify')),
  CONSTRAINT "Refund_status_check_ecb03b57" CHECK ("status" IN ('submitting', 'pending', 'processed', 'failed', 'unknown')),
  FOREIGN KEY ("merchantId", "paymentId") REFERENCES public."Payment"("merchantId", "id") ON DELETE RESTRICT
);

CREATE INDEX "Refund_merchantId_createdAt_idx_f2cf7716" ON public."Refund" ("merchantId", "createdAt");

CREATE INDEX "Refund_merchantId_paymentId_idx_3cd9d541" ON public."Refund" ("merchantId", "paymentId");

COMMIT;
