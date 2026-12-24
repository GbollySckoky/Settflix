# Settlix dashboard API additions

Paths below are relative to the API prefix. Use the merchant login token for merchant routes and the staff login token for /admin routes. The Swagger authorization schemes are bearer and adminBearer respectively.

## Deployment

The database must have the current merchant, staff, audit, provider and payment tables. For an existing installation missing the new columns, apply scripts/dashboard-access.sql once after the base tables exist. The script runs in a transaction. It does not create missing base tables. Skip it if the columns have already been provisioned from the latest Prisma contract. Password recovery requires a configured mail sender.

## Merchant dashboard

Use /merchants/{merchantId} as the prefix. Member changes take a membership ID from the members list. Payment history takes the payment ID.

| Method | Relative path | Who can use it |
| --- | --- | --- |
| GET | /me | Any member can read their own role |
| PATCH | / | Owner can edit businessName, country and website |
| PATCH | /members/{memberId}/role | Owner can assign ADMIN, FINANCE, DEVELOPER or VIEWER |
| DELETE | /members/{memberId} | Owner can remove a non-owner membership |
| GET | /invitations | Owner can list pending, unexpired invites |
| PATCH | /invitations/{invitationId}/revoke | Owner |
| GET | /analytics | Owner, admin or finance |
| GET | /payment-attempts | Owner, admin or finance |
| GET | /payments/{paymentId}/attempts | Owner, admin or finance |

Use the existing invite endpoint with the same email to replace an invitation. Removing membership leaves the login and other memberships intact.

## Settlix staff dashboard

Use /admin as the prefix. SUPER_ADMIN and ADMIN have access to the operations below except for staff invitations, which require SUPER_ADMIN.

| Method | Relative path | Additional roles |
| --- | --- | --- |
| GET | /auth/invitations | SUPER_ADMIN only |
| PATCH | /users/{id}/suspend or /users/{id}/reactivate | None |
| GET | /customers and /customers/{id} | SUPPORT |
| GET | /transactions/{id} and /transactions/{id}/attempts | FINANCE, SUPPORT |
| GET | /payment-attempts and /refunds/{id} | FINANCE, SUPPORT |
| GET | /settlements/{id} and /reconciliations/{id} | FINANCE |
| GET | /unreconciled-payments | FINANCE |
| GET | /audit-logs/{id} | None |
| GET | /analytics/payments | FINANCE |
| GET | /providers and /merchants/{id}/routing | FINANCE, SUPPORT |
| PATCH | /merchants/{id}/routing/{providerId} | None |
| GET | /ledger/accounts, /ledger/journals and /ledger/entries | FINANCE |
| GET | /webhooks | SUPPORT |
| POST | /webhooks/{id}/retry | None |

For routing, send a priority integer from 1 to 1000. Lower values come first. The default is 100. Ties follow Paystack, Flutterwave, then Monnify. The existing eligibility checks and explicit customer selection still apply.

Analytics groups successful gross payment volume by currency, before fees and refunds. Date filters use creation time. Use ISO timestamps with timezone offsets for from and to. Provider counts describe attempts, not live availability. Unreconciled payments include successful payments with no recorded check. A pending reconciliation is an existing check with outcome pending.

Lists support page and limit where shown in Swagger. Attempt filters include gateway, status, from and to. Staff can additionally supply merchantId. Webhook monitoring uses the retained BullMQ verification jobs. With Redis disabled, the endpoint reports inline processing and no history. Only failed retained jobs can be retried.

## Password recovery

Use POST /auth/forgot-password for merchants and POST /admin/auth/forgot-password for staff. Submit an email field. Use the matching /reset-password route under the same prefix with token and password. Tokens expire after 15 minutes and are single use. A new password requires 12 or more characters and at most 72 UTF-8 bytes. Sign in again after resetting.
