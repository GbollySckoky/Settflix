# Merchant API keys

Owners can create keys with `POST /merchants/{merchantId}/api-keys`, list metadata with `GET`, and revoke one with `DELETE /merchants/{merchantId}/api-keys/{id}`. The raw key is returned only once and is stored as a SHA-256 hash. Send it in the `x-api-key` header to `POST /merchants/{merchantId}/payments/api/checkout-sessions`. Keys can be labeled `TEST` or `LIVE` and can have an expiry date. The label is key metadata; the active provider credentials still determine whether gateway requests use sandbox or live mode.
