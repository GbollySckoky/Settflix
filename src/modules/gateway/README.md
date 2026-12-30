# Hosted payment gateways

The platform uses one account per gateway across merchants. MerchantProvider controls which gateways each merchant may use. This implementation does not route funds into separate merchant accounts. Provider verification checks the gateway credentials configured by Settlix; merchants do not submit or own gateway credentials in this model.

## Setup

1. Check the database schema against the emitted Prisma contract. For a database already using the merchant-provider schema, scripts/add-payment-attempt-checkout-url.sql adds the nullable checkout URL column. It does not install the rest of the schema.
2. Set PAYMENT_REDIRECT_URL to the HTTPS return page on the guest checkout frontend. For local development only, set ALLOW_LOCAL_HTTP_REDIRECTS=true to permit an HTTP loopback URL such as http://localhost:5173/checkout/return. Keep it false in production. Set the provider credentials shown in .env.example. Start with test keys. MONNIFY_ENV defaults to sandbox and accepts live for production.
3. The merchant owner registers a provider with `POST /merchants/{merchantId}/providers`, verifies Settlix's configured account with `POST /merchants/{merchantId}/providers/{providerId}/verify`, then enables it with `PATCH /merchants/{merchantId}/providers/{providerId}` and `{ "isActive": true }`. No customer login is required. XOF is currently excluded. Monnify accepts NGN card or transfer and USD card when enabled. Gateway accounts must support the requested method and currency.

Owners can inspect routing with `GET /merchants/{merchantId}/routing` and set a provider's priority with `PATCH /merchants/{merchantId}/routing/{providerId}` and `{ "priority": 10 }`. Lower numbers are tried first. Priorities must be integers from 1 through 1000.

## Checkout

All routes below use POST under /merchants/{merchantId}/payments.

- An authenticated owner or admin calls /checkout-sessions with amount, currency, reference, idempotencyKey and optional metadata. Server integrations can call /api/checkout-sessions using the merchant `x-api-key`. Checkout sessions are stored and the resulting checkoutToken expires after 15 minutes. Its payload is readable. Keep secrets out of metadata.
- The guest sends checkoutToken, optional paymentGateway, paymentMethod and a customer object containing firstName, lastName, email and phone to /initialize. Redirect the browser to data.checkoutUrl. Repeated requests with the same order and method reuse the pending checkout. Keep the token for the return page and avoid putting it in the URL.
- On return, send only checkoutToken to /verify. The server queries the provider. Use /status with the same body to read local state without a provider call. The redirect alone does not establish payment success.
- If the token expires, an authorized merchant can issue a fresh one using the exact original order. An unresolved initialization without a URL blocks a second attempt. Check the provider before taking further action. Monnify needs the returned transaction reference for verification, so a lost initialization response can require manual reconciliation.

Inbound and merchant-facing webhooks are documented in ../webhook/README.md. Successful payments post a balanced ledger journal; see ../ledger/README.md.

## Provider references

- [Paystack transactions](https://paystack.com/docs/api/transaction/)
- [Flutterwave hosted checkout](https://developer.flutterwave.com/docs/collections-inflow/flutterwave-standard) and [verification](https://developer.flutterwave.com/api/transactions/verify-transaction-with-tx-ref)
- [Monnify checkout](https://developers.monnify.com/docs/collections/one-time-payments/checkout-api) and [sandbox verification](https://developers.monnify.com/blog/testing-pay-with-transfer-on-monnify-sandbox)

## Routing and retries

Omit paymentGateway on /initialize to try locally eligible providers in the order Paystack, Flutterwave, Monnify. Settlix checks merchant activation, verification, method support and configuration before contacting one gateway. An explicit selection stays pinned.

After verification records a failed attempt, POST /retry with the same checkout token, customer and payment method. Omit paymentGateway to use the next eligible unused provider. Each retry creates a new hosted checkout, so the guest must complete the new checkout. Never retry an unknown or pending charge on another gateway. A timeout requires verification or manual investigation.

Owners can create rules at `POST /merchants/{merchantId}/routing-rules`. Rules may constrain a gateway, currency and method and set priority. `AUTOMATIC` routes by priority, `MANUAL` requires an explicit gateway, and `HYBRID` accepts an explicit gateway or falls back to priority. Existing provider priorities remain the fallback when no matching rule is configured.
