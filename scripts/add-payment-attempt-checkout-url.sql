-- For installations already running the merchant-provider schema.
ALTER TABLE public."PaymentAttempt" ADD COLUMN IF NOT EXISTS "checkoutUrl" text;
