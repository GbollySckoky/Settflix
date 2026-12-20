# Settlix staff access

Use the same PostgreSQL DATABASE_URL for the app and CLI. Apply scripts/add-platform-admin.sql if the PlatformAdmin table is missing, then scripts/add-platform-admin-invitations.sql if PlatformAdminInvitation is missing. Staff accounts live only in PlatformAdmin. A matching merchant email has separate credentials, permissions and account ID. Emitting a Prisma contract does not apply these SQL changes.

Set ADMIN_JWT_SECRET_KEY to an independent random secret of at least 32 characters. Configure the existing mail sender, and the worker if using Redis.

## Upgrading the old shared identity schema

If PlatformAdmin still has a userId column, stop staff traffic and back up the database. Run scripts/separate-platform-admin.sql before adding any missing invitation table. This preserves staff IDs, names, roles and active flags. It revokes pending staff invitations. Previously accepted invitations keep their history. Merchant accounts remain untouched. Previous staff sessions will require a new login.

An authorized database operator must initialize a separate password for each migrated, active and verified staff account using a trusted terminal. This command only sets a missing password and cannot overwrite one.

```sh
STAFF_EMAIL=staff@example.com npm run staff:init-password
```

## First administrator

Set SUPER_ADMIN_EMAIL, SUPER_ADMIN_FIRST_NAME and SUPER_ADMIN_LAST_NAME in the local environment. Use an unused staff mailbox you control. The seed treats the email as verified. Check the database target before running.

```sh
npm run seed:super-admin
```

Enter the password twice at the hidden terminal prompt. Use at least 12 characters and at most 72 UTF-8 bytes. Existing accounts are never promoted by this command. If any super admin already exists, even an inactive one, the command makes no changes.

## Staff onboarding

1. Sign in with POST /admin/auth/login using email and password. In Swagger, paste data.access_token into adminBearer.
2. As SUPER_ADMIN, POST /admin/auth/invite with firstName, lastName, email and role. Choose SUPER_ADMIN, ADMIN, FINANCE or SUPPORT. Keep the returned invitation ID if you need to revoke it.
3. The recipient submits token and password to POST /admin/auth/accept-invite. Choose a new staff password even if you have a merchant account. The invitation determines the email and role.
4. Sign in through staff login. GET /admin/auth/me returns adminId, email and role. Reauthenticate after a role or access change.

Invitations expire after 24 hours. Sending a replacement invalidates the previous invitation. PATCH /admin/auth/invitations/{id}/revoke cancels a pending invitation.

GET /admin/staff accepts page and limit. Use the returned staff id (not userId) for PATCH /admin/staff/{id}/role with a role body, or PATCH /admin/staff/{id}/deactivate and PATCH /admin/staff/{id}/reactivate without a body. You cannot change your own role or access. Deactivation or loss of SUPER_ADMIN revokes invitations issued by that staff member.
