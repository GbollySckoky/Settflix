# Inbound payment webhooks

Configure each provider dashboard with the public HTTPS origin of this Nest app and the matching path. These are provider callbacks and do not use a checkout token or merchant JWT.

| Path | Event | Configuration |
| --- | --- | --- |
| POST /webhooks/paystack | charge.success | Set PAYSTACK_WEBHOOK_SECRET to the complete signing secret. The timestamped signature accepts five minutes of clock skew. With no signing secret configured, legacy x-paystack-signature uses PAYSTACK_SECRET_KEY. |
| POST /webhooks/flutterwave | charge.completed | Set FLUTTERWAVE_WEBHOOK_SECRET to the dashboard secret hash. Use FLUTTERWAVE_WEBHOOK_MODE=verif-hash for the v3 integration. Set hmac only when your provider sends flutterwave-signature as base64 HMAC-SHA256. |
| POST /webhooks/monnify | SUCCESSFUL_TRANSACTION | Use the existing MONNIFY_SECRET_KEY for monnify-signature. |

Keep the raw JSON bytes intact through any proxy. Never log the secret hash or the incoming headers. Use sandbox credentials for testing. Keep provider environments separate.

## Processing

Authenticated events trigger a server-side verification lookup using the gateway and stored attempt reference. The database supplies the merchant and payment IDs. Only a matching successful gateway response can complete a payment. The existing transaction updates the attempt and payment together. Repeated success notifications preserve the original paidAt.

With REDIS_URL, BullMQ enqueues only gateway and reference fields on payment-webhooks. A worker in the Nest process retries transient failures up to eight total attempts with exponential backoff. Monitor failed jobs and investigate unresolved attempts. The HTTP 200 acknowledges queueing, not settlement. Without Redis, verification runs during the request. Pending verification returns 503 so the provider can retry. Unsupported authenticated events and unknown references are acknowledged without changing payments.

These callbacks do not process refunds, disputes, settlements, outgoing merchant notifications or ledger entries.

## References

- [Paystack webhooks](https://paystack.com/docs/payments/webhooks/)
- [Flutterwave webhooks](https://developer.flutterwave.com/docs/webhooks)
- [Monnify event types](https://developers.monnify.com/docs/webhooks/event-types)
