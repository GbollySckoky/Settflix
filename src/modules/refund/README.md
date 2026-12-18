# Merchant refunds

Apply scripts/add-refund.sql after the payment and settlement schema. The settlement module also checks this table. Use sandbox keys during testing. The configured platform credentials authorize the actual provider request.

Only the merchant owner may POST /merchants/{merchantId}/refunds. Use a different idempotency key for each intentional refund. Send a positive decimal string in the payment currency, using the full original amount for a full refund.

```json
{
  "paymentId": "550e8400-e29b-41d4-a716-446655440001",
  "amount": "150.50",
  "reason": "Order cancelled",
  "idempotencyKey": "order-42-refund-1"
}
```

HTTP 202 acknowledges a recorded request. Read data.status. Owners, admins and finance members can GET the collection or /{id}, and POST /{id}/refresh to poll the original provider. A processed refund counts toward the cumulative refund limit. The original payment remains a record of the charge. No settlement adjustments or ledger postings are generated.

A submitting, unknown or pending refund blocks further refunds for the same payment. If a provider response is lost and no provider refund ID was saved, check the provider dashboard and reconcile manually. Do not submit another refund to recover a missing response. Monnify can be queried by the original Settlix refund ID. No background polling runs.

- [Paystack](https://paystack.com/docs/api/refund/) uses the attempt reference and minor units.
- [Flutterwave](https://developer.flutterwave.com/docs/payment-operations/refunds) uses the verified transaction ID. Enable partial refunds on the provider dashboard before setting FLUTTERWAVE_PARTIAL_REFUNDS=true. A plain completed status is still pending disbursement.
- [Monnify](https://developers.monnify.com/docs/collections/manage-payments/refunds) uses the provider transaction reference. This integration accepts NGN refunds of at least 100.
