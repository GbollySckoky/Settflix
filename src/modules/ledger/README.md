# Merchant ledger

Successful provider verification posts a balanced journal in the same database transaction as the payment state change: debit gateway clearing and credit merchant payable. Processed refunds reverse these balances for the refunded amount. A settlement receipt reported at the expected net amount debits merchant payable and processor fees and credits gateway clearing. A discrepancy is recorded but does not post a settlement journal until resolved.

The first successful payment creates the required `gateway-clearing-{provider}` ASSET account and `merchant-payable` LIABILITY account for that currency. Settlement posting creates a `processor-fees` EXPENSE account when fees are nonzero.

Owners can post an idempotent balanced journal at `POST /merchants/{merchantId}/ledger/journals`. The API rejects unbalanced entries, inactive or cross-merchant accounts, and currency mismatches. Owners and finance members can read ledger accounts, journals and entries.
