# Inbound payment webhooks

Configure each provider dashboard with the public HTTPS origin of this Nest app and the matching path. These are provider callbacks and do not use a checkout token or merchant JWT.

| Path                       | Event                  | Configuration                                                                                                                                                                                                      |
| -------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST /webhooks/paystack    | charge.success         | Set PAYSTACK_WEBHOOK_SECRET to the complete signing secret. The timestamped signature accepts five minutes of clock skew. With no signing secret configured, legacy x-paystack-signature uses PAYSTACK_SECRET_KEY. |
| POST /webhooks/flutterwave | charge.completed       | Set FLUTTERWAVE_WEBHOOK_SECRET to the dashboard secret hash. Use FLUTTERWAVE_WEBHOOK_MODE=verif-hash for the v3 integration. Set hmac only when your provider sends flutterwave-signature as base64 HMAC-SHA256.   |
| POST /webhooks/monnify     | SUCCESSFUL_TRANSACTION | Use the existing MONNIFY_SECRET_KEY for monnify-signature.                                                                                                                                                         |

Keep the raw JSON bytes intact through any proxy. Never log the secret hash or the incoming headers. Use sandbox credentials for testing. Keep provider environments separate.

## Processing

Authenticated events trigger a server-side verification lookup using the gateway and stored attempt reference. The database supplies the merchant and payment IDs. Only a matching successful gateway response can complete a payment. The existing transaction updates the attempt and payment together. Repeated success notifications preserve the original paidAt.

With REDIS_URL, BullMQ enqueues only gateway and reference fields on payment-webhooks. A worker in the Nest process retries transient failures up to eight total attempts with exponential backoff. Monitor failed jobs and investigate unresolved attempts. The HTTP 200 acknowledges queueing, not settlement. Without Redis, verification runs during the request. Pending verification returns 503 so the provider can retry. Unsupported authenticated events and unknown references are acknowledged without changing payments.

These callbacks do not process refunds, disputes or provider settlements.

Authenticated callbacks with a known attempt are persisted as `WebhookEvent` records before processing. Owners can inspect them at `GET /merchants/{merchantId}/webhook-events` and retry a failed incoming event at `POST /merchants/{merchantId}/webhook-events/{id}/retry`.

Owners can register outgoing endpoints at `POST /merchants/{merchantId}/webhook-endpoints` with an HTTPS URL and event names such as `payment.succeeded` and `payment.failed`. The response returns the signing secret once. It is encrypted at rest with `WEBHOOK_ENCRYPTION_KEY` (or a key derived from `JWT_SECRET_KEY` when unset). Outgoing deliveries are persisted and retried with exponential backoff up to eight attempts. Delivery signatures use `x-settlix-signature: sha256=<hex HMAC-SHA256 of the exact JSON body>`; verify using the signing secret and raw request bytes. Inspect delivery attempts at `GET /merchants/{merchantId}/webhook-deliveries` and retry one at `POST /merchants/{merchantId}/webhook-deliveries/{id}/retry`.

## References

- [Paystack webhooks](https://paystack.com/docs/payments/webhooks/)
- [Flutterwave webhooks](https://developer.flutterwave.com/docs/webhooks)
- [Monnify event types](https://developers.monnify.com/docs/webhooks/event-types)
