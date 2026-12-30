# Merchant onboarding

## Deployment

- Configure DATABASE_URL and JWT_SECRET_KEY.
- Verification emails and merchant invitations use RESEND_MAILER_API_KEY and RESEND_FROM_EMAIL. RESEND_AUTH_FROM_EMAIL optionally overrides the verification sender. If an invitation cannot be delivered, it is revoked and the request fails with 503.
- Set REDIS_URL (for example redis://127.0.0.1:6379) and restart the app to run the BullMQ worker in the NestJS process. Leave it blank for direct Resend delivery. Protect Redis access because queued jobs contain verification codes. Completed and permanently failed jobs are removed.
- With redis-server installed, run `TEST_LOCAL_REDIS=1 npx vitest run src/infrastructure/mail/mail.integration.spec.ts` for an isolated worker check with mocked delivery.
- For an existing database matching the previous merchant schema, review scripts/merchant-eligibility.sql before rollout. It adds one column with a default of false, preserving existing ownership through MerchantMember. Review existing independent users before explicitly granting first-merchant eligibility. A createdById alone does not grant ownership.
- The checked-in migration history still contains an older Post/User schema. The SQL patch alone cannot upgrade that schema. Reconcile the migration baseline and preserve old data before migrating. The generated contract is already updated.
- Supply a Bearer token on all merchant routes. The JWT identifies the caller. Access is checked against database memberships.

## Independent registration

1. POST /auth/signup with firstName, lastName, email and passwordHash (the existing API field for the password, hashed by the server). Use HTTPS. Never include an invitation token for an independent signup.
2. POST /auth/verify-email with email and the six-digit code. Use the returned access_token. To request a replacement after one minute, POST /auth/resend-verification with email and passwordHash.
3. POST /merchants with businessName, website and country. The first creation consumes eligibility and creates an OWNER membership in the same transaction. Further creation requires an existing OWNER membership.
4. GET /merchants lists memberships’ merchants. GET /merchants/:merchantId and GET /merchants/:merchantId/members require membership.

## Invitations

1. The owner sends POST /merchants/:merchantId/invite with firstName, lastName, email and role (ADMIN, DEVELOPER, FINANCE or VIEWER). A replacement revokes earlier pending invitations for the same merchant and email.
2. A new invitee supplies the emailed token as invitationToken on /auth/signup and verifies their email. Existing accounts sign in with /auth/login. Only token-based registration marks a new account invitation-only. A pending invitation by itself does not restrict independent signup.
3. POST /merchants/invitations/accept with the signed-in recipient’s Bearer token and a JSON body containing token (the emailed invitation token). The token expires after 24 hours. Acceptance creates the assigned membership and consumes the invitation atomically.
