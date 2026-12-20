-- Apply before deploying the merchant management routes and checkout guard.
ALTER TABLE public."Merchant"
  ADD COLUMN "status" text NOT NULL DEFAULT 'ACTIVE'
  CONSTRAINT "Merchant_status_check_1527ac15" CHECK ("status" IN ('ACTIVE','SUSPENDED'));
