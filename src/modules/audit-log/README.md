# Merchant audit logs

Apply scripts/add-audit-log.sql once after the Merchant table exists and before enabling the updated application. The SQL installs the append-only trigger as well as the table and indexes. A schema generated solely from the Prisma contract will not include that trigger. Use a separate database owner for migrations and grant the application only SELECT and INSERT on AuditLog.

The owner of a merchant can read GET /merchants/{merchantId}/audit-logs and GET /merchants/{merchantId}/audit-logs/{id} with a bearer token. Filters include action, actorId, resourceId, from, to, page and limit. Dates are inclusive. Use ISO timestamps with a timezone. Payment attempt events use the payment ID to group retries.

Audit entries are inserted inside the same transaction as each covered change. They record actor type, user ID for authenticated user actions, action, resource ID, timestamps and optional state labels. Guests, gateway results and system tasks have no user ID. The trail covers merchant creation, invitation creation and acceptance, provider configuration, ledger account creation, payment creation and attempts, payment results, refund requests and results, reconciliation checks, settlement creation and receipt reports.

This is a history of committed changes starting at deployment. It does not include earlier activity, login attempts, denied requests or reads. A database administrator with permission to disable triggers can still modify the table.
