#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1284dccddcd268078786f573462b510f2801109b281ac71558d4ef4fcceb60fc/contract.js';
import endContract from '../../snapshots/1284dccddcd268078786f573462b510f2801109b281ac71558d4ef4fcceb60fc/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract.js';
import startContract from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  rawSql,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      rawSql({
        id: 'guard.legacy',
        label: 'Require empty legacy tables',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'Require empty legacy tables', sql: `DO $guard$
BEGIN
  LOCK TABLE public."Post", public."User" IN ACCESS EXCLUSIVE MODE;
  IF EXISTS (SELECT FROM public."Post") OR EXISTS (SELECT FROM public."User") THEN
    RAISE EXCEPTION 'Legacy Post or User has rows. Stop and plan a data migration.';
  END IF;
END
$guard$` },
        ],
        postcheck: [],
      }),
      rawSql({
        id: 'staff.tables',
        label: 'Create or retain existing staff accounts and invitations',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'Create or retain existing staff accounts and invitations', sql: `CREATE TABLE IF NOT EXISTS public."PlatformAdmin" (
  "id" text PRIMARY KEY,
  "firstName" text NOT NULL,
  "lastName" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "passwordHash" text,
  "emailVerified" boolean NOT NULL DEFAULT false,
  "role" text NOT NULL CONSTRAINT "PlatformAdmin_role_check_03dba34f"
    CHECK ("role" IN ('SUPER_ADMIN','ADMIN','FINANCE','SUPPORT')),
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL
)` },
          { description: 'Create or retain existing staff accounts and invitations', sql: `ALTER TABLE public."PlatformAdmin" ADD COLUMN IF NOT EXISTS "resetHash" text, ADD COLUMN IF NOT EXISTS "resetExpiresAt" timestamptz(3)` },
          { description: 'Create or retain existing staff accounts and invitations', sql: `CREATE TABLE IF NOT EXISTS public."PlatformAdminInvitation" (
  id text PRIMARY KEY,
  "invitedById" text NOT NULL REFERENCES public."PlatformAdmin"(id),
  email text NOT NULL,
  "firstName" text NOT NULL,
  "lastName" text NOT NULL,
  role text NOT NULL CONSTRAINT "PlatformAdminInvitation_role_check_03dba34f"
    CHECK (role IN ('SUPER_ADMIN','ADMIN','FINANCE','SUPPORT')),
  "tokenHash" text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'PENDING' CONSTRAINT "PlatformAdminInvitation_status_check_53f670cc"
    CHECK (status IN ('PENDING','ACCEPTED','EXPIRED','REVOKED')),
  "expiresAt" timestamptz(3) NOT NULL,
  "acceptedAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT now()
)` },
          { description: 'Create or retain existing staff accounts and invitations', sql: `CREATE INDEX IF NOT EXISTS "PlatformAdminInvitation_email_idx_46df9cad" ON public."PlatformAdminInvitation"(email)` },
          { description: 'Create or retain existing staff accounts and invitations', sql: `CREATE INDEX IF NOT EXISTS "PlatformAdminInvitation_invitedById_idx_61689f37" ON public."PlatformAdminInvitation"("invitedById")` },
        ],
        postcheck: [],
      }),
      ...this.renameColumn({ schema: 'public', table: 'User', column: 'name', to: 'firstName' }),
      this.dropTable({ schema: 'public', table: 'Post' }),
      this.dropDefault({ schema: 'public', table: 'User', column: 'id' }),
      this.dropColumn({ schema: 'public', table: 'User', column: 'username' }),
      this.createTable({
        schema: 'public',
        table: 'AuditLog',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('actorId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('actorType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('current', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('previous', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resourceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Customer',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('firstName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'JournalEntry',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'json', { codecRef: { codecId: 'pg/json@1' } }),
          col('paymentId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'JournalEntry_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'JournalEntry_type_check_51dc68df',
            sql`"type" IN ('PAYMENT', 'REFUND', 'CHARGEBACK', 'SETTLEMENT', 'FEE', 'REVERSAL', 'ADJUSTMENT')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'LedgerAccount',
        columns: [
          col('code', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', {
            notNull: true,
            default: lit('NGN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantProviderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'LedgerAccount_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'LedgerAccount_type_check_d752447f',
            sql`"type" IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'LedgerEntry',
        columns: [
          col('amount', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('direction', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('journalEntryId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ledgerAccountId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'LedgerEntry_direction_check_e2bfd96c',
            sql`"direction" IN ('DEBIT', 'CREDIT')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Merchant',
        columns: [
          col('businessName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('country', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('website', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Merchant_status_check_1527ac15',
            sql`"status" IN ('ACTIVE', 'SUSPENDED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'MerchantApiKey',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('environment', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('keyHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keyPreview', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastUsedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('revokedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'MerchantApiKey_environment_check_6cd03fea',
            sql`"environment" IN ('TEST', 'LIVE')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'MerchantInvitation',
        columns: [
          col('acceptedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('firstName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('invitedById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('passwordHash', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('tokenHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'MerchantInvitation_role_check_892f6fb1',
            sql`"role" IN ('OWNER', 'ADMIN', 'DEVELOPER', 'FINANCE', 'VIEWER')`,
          ),
          checkExpression(
            'MerchantInvitation_status_check_53f670cc',
            sql`"status" IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'MerchantMember',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantInvitationId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'MerchantMember_role_check_892f6fb1',
            sql`"role" IN ('OWNER', 'ADMIN', 'DEVELOPER', 'FINANCE', 'VIEWER')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'MerchantProvider',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('isVerified', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('priority', 'int4', {
            notNull: true,
            default: lit(100),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('provider', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'MerchantProvider_provider_check_1d8dd5f6',
            sql`"provider" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Payment',
        columns: [
          col('PaymentMethod', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('amount', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('customerId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('paidAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('paymentGateway', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('created'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Payment_PaymentMethod_check_be540498',
            sql`"PaymentMethod" IN ('card', 'bank', 'applePay', 'ussd', 'mobileMoney', 'bankTransfer')`,
          ),
          checkExpression(
            'Payment_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'Payment_paymentGateway_check_29655696',
            sql`"paymentGateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'Payment_status_check_eda13ee7',
            sql`"status" IN ('created', 'pending', 'processing', 'success', 'failed', 'cancelled', 'expired', 'reversed')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'PaymentAttempt',
        columns: [
          col('attemptNumber', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('checkoutUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('completedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('failureCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('failureReason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantProviderId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('paymentGateway', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentMethod', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('providerReference', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'PaymentAttempt_paymentGateway_check_29655696',
            sql`"paymentGateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'PaymentAttempt_paymentMethod_check_f9658a68',
            sql`"paymentMethod" IN ('card', 'bank', 'applePay', 'ussd', 'mobileMoney', 'bankTransfer')`,
          ),
          checkExpression(
            'PaymentAttempt_status_check_8adf8797',
            sql`"status" IN ('initiated', 'pending', 'ongoing', 'processing', 'queued', 'success', 'failed', 'declined', 'abandoned', 'reversed', 'unknown')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Reconciliation',
        columns: [
          col('attemptReference', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('attemptStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('checkedById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expectedAmount', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('expectedCurrency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('gateway', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('gatewayAmount', 'numeric(16,2)', {
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 16, scale: 2 } },
          }),
          col('gatewayCurrency', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('gatewayStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('outcome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentStatus', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Reconciliation_attemptStatus_check_d7ff2065',
            sql`"attemptStatus" IN ('initiated', 'pending', 'ongoing', 'processing', 'queued', 'success', 'failed', 'declined', 'abandoned', 'reversed', 'unknown')`,
          ),
          checkExpression(
            'Reconciliation_expectedCurrency_check_e30a95c1',
            sql`"expectedCurrency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'Reconciliation_gateway_check_d8484d3f',
            sql`"gateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'Reconciliation_outcome_check_ae16aa17',
            sql`"outcome" IN ('matched', 'mismatch', 'pending', 'unavailable', 'missing_attempt')`,
          ),
          checkExpression(
            'Reconciliation_paymentStatus_check_ec2aa816',
            sql`"paymentStatus" IN ('created', 'pending', 'processing', 'success', 'failed', 'cancelled', 'expired', 'reversed')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Refund',
        columns: [
          col('amount', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('attemptReference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('gateway', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('providerRefundId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestedById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('submitting'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('transactionReference', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Refund_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'Refund_gateway_check_d8484d3f',
            sql`"gateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'Refund_status_check_ecb03b57',
            sql`"status" IN ('submitting', 'pending', 'processed', 'failed', 'unknown')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Settlement',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('feeAmount', 'numeric(16,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 16, scale: 2 } },
          }),
          col('gateway', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('grossAmount', 'numeric(16,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 16, scale: 2 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('netAmount', 'numeric(16,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 16, scale: 2 } },
          }),
          col('receivedAmount', 'numeric(16,2)', {
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 16, scale: 2 } },
          }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reportedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('reportedById', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Settlement_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'Settlement_gateway_check_d8484d3f',
            sql`"gateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'Settlement_status_check_5540db45',
            sql`"status" IN ('pending', 'reported_received', 'discrepancy')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'SettlementItem',
        columns: [
          col('amount', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reconciliationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('settlementId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('emailVerified', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('firstMerchantEligible', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('isSuspended', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('resetExpiresAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('resetHash', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('sessionsRevokedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationAttempts', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('lastName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'lastName' }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('passwordHash', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'passwordHash' }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'verificationCode' }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationCodeExpiresAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'verificationCodeExpiresAt' }),
      this.setNotNull({ schema: 'public', table: 'User', column: 'firstName' }),
      this.alterColumnType({
        schema: 'public',
        table: 'User',
        column: 'id',
        type: 'text',
        operationClass: 'widening',
      }),
      this.addUnique({
        schema: 'public',
        table: 'Customer',
        constraint: 'Customer_merchantId_email_key',
        columns: ['merchantId', 'email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Customer',
        constraint: 'Customer_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'JournalEntry',
        constraint: 'JournalEntry_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'JournalEntry',
        constraint: 'JournalEntry_merchantId_idempotencyKey_key',
        columns: ['merchantId', 'idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'JournalEntry',
        constraint: 'JournalEntry_reference_key',
        columns: ['reference'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'LedgerAccount',
        constraint: 'LedgerAccount_merchantId_code_currency_key',
        columns: ['merchantId', 'code', 'currency'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'LedgerAccount',
        constraint: 'LedgerAccount_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantApiKey',
        constraint: 'MerchantApiKey_keyHash_key',
        columns: ['keyHash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantInvitation',
        constraint: 'MerchantInvitation_tokenHash_key',
        columns: ['tokenHash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantMember',
        constraint: 'MerchantMember_merchantInvitationId_key',
        columns: ['merchantInvitationId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantMember',
        constraint: 'MerchantMember_userId_merchantId_key',
        columns: ['userId', 'merchantId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantProvider',
        constraint: 'MerchantProvider_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantProvider',
        constraint: 'MerchantProvider_merchantId_provider_key',
        columns: ['merchantId', 'provider'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Payment',
        constraint: 'Payment_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Payment',
        constraint: 'Payment_merchantId_idempotencyKey_key',
        columns: ['merchantId', 'idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Payment',
        constraint: 'Payment_reference_key',
        columns: ['reference'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PaymentAttempt',
        constraint: 'PaymentAttempt_paymentId_attemptNumber_key',
        columns: ['paymentId', 'attemptNumber'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PaymentAttempt',
        constraint: 'PaymentAttempt_reference_key',
        columns: ['reference'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Reconciliation',
        constraint: 'Reconciliation_merchantId_paymentId_id_key',
        columns: ['merchantId', 'paymentId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Refund',
        constraint: 'Refund_gateway_providerRefundId_key',
        columns: ['gateway', 'providerRefundId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Refund',
        constraint: 'Refund_merchantId_idempotencyKey_key',
        columns: ['merchantId', 'idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Settlement',
        constraint: 'Settlement_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Settlement',
        constraint: 'Settlement_merchantId_reference_key',
        columns: ['merchantId', 'reference'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'SettlementItem',
        constraint: 'SettlementItem_merchantId_paymentId_key',
        columns: ['merchantId', 'paymentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AuditLog',
        index: 'AuditLog_merchantId_action_idx_a19eac91',
        columns: ['merchantId', 'action'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AuditLog',
        index: 'AuditLog_merchantId_actorId_idx_f0aae096',
        columns: ['merchantId', 'actorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AuditLog',
        index: 'AuditLog_merchantId_createdAt_id_idx_edbfdbfb',
        columns: ['merchantId', 'createdAt', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AuditLog',
        index: 'AuditLog_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AuditLog',
        index: 'AuditLog_merchantId_resourceId_idx_8b881d23',
        columns: ['merchantId', 'resourceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Customer',
        index: 'Customer_id_email_idx_ecc32872',
        columns: ['id', 'email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Customer',
        index: 'Customer_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'JournalEntry',
        index: 'JournalEntry_merchantId_createdAt_idx_f2cf7716',
        columns: ['merchantId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'JournalEntry',
        index: 'JournalEntry_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'JournalEntry',
        index: 'JournalEntry_merchantId_paymentId_idx_3cd9d541',
        columns: ['merchantId', 'paymentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'JournalEntry',
        index: 'JournalEntry_merchantId_type_idx_44a46d82',
        columns: ['merchantId', 'type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerAccount',
        index: 'LedgerAccount_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerAccount',
        index: 'LedgerAccount_merchantId_merchantProviderId_idx_570589c1',
        columns: ['merchantId', 'merchantProviderId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerAccount',
        index: 'LedgerAccount_merchantId_type_idx_44a46d82',
        columns: ['merchantId', 'type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerAccount',
        index: 'LedgerAccount_merchantProviderId_idx_8f757060',
        columns: ['merchantProviderId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerEntry',
        index: 'LedgerEntry_merchantId_createdAt_idx_f2cf7716',
        columns: ['merchantId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerEntry',
        index: 'LedgerEntry_merchantId_journalEntryId_idx_90c0e245',
        columns: ['merchantId', 'journalEntryId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerEntry',
        index: 'LedgerEntry_merchantId_ledgerAccountId_createdAt_idx_7457906c',
        columns: ['merchantId', 'ledgerAccountId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LedgerEntry',
        index: 'LedgerEntry_merchantId_ledgerAccountId_idx_11a89f3e',
        columns: ['merchantId', 'ledgerAccountId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Merchant',
        index: 'Merchant_createdById_idx_8bf640ed',
        columns: ['createdById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantApiKey',
        index: 'MerchantApiKey_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantApiKey',
        index: 'MerchantApiKey_merchantId_isActive_idx_4fb4ecff',
        columns: ['merchantId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantInvitation',
        index: 'MerchantInvitation_invitedById_idx_61689f37',
        columns: ['invitedById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantInvitation',
        index: 'MerchantInvitation_merchantId_email_idx_2ae1de11',
        columns: ['merchantId', 'email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantInvitation',
        index: 'MerchantInvitation_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantMember',
        index: 'MerchantMember_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantMember',
        index: 'MerchantMember_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantProvider',
        index: 'MerchantProvider_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantProvider',
        index: 'MerchantProvider_merchantId_isActive_idx_4fb4ecff',
        columns: ['merchantId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_customerId_idx_b2a8a46c',
        columns: ['customerId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_merchantId_createdAt_idx_f2cf7716',
        columns: ['merchantId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_merchantId_customerId_idx_ec2ff4eb',
        columns: ['merchantId', 'customerId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_merchantId_status_idx_e68fb14e',
        columns: ['merchantId', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_merchantProviderId_idx_8f757060',
        columns: ['merchantProviderId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_paymentGateway_providerReference_idx_57a4f405',
        columns: ['paymentGateway', 'providerReference'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_paymentId_idx_b2fe9a10',
        columns: ['paymentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Reconciliation',
        index: 'Reconciliation_merchantId_outcome_createdAt_idx_f5b4bb62',
        columns: ['merchantId', 'outcome', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Reconciliation',
        index: 'Reconciliation_merchantId_paymentId_createdAt_idx_35e587f8',
        columns: ['merchantId', 'paymentId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Reconciliation',
        index: 'Reconciliation_merchantId_paymentId_idx_3cd9d541',
        columns: ['merchantId', 'paymentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Refund',
        index: 'Refund_merchantId_createdAt_idx_f2cf7716',
        columns: ['merchantId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Refund',
        index: 'Refund_merchantId_paymentId_idx_3cd9d541',
        columns: ['merchantId', 'paymentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Settlement',
        index: 'Settlement_merchantId_createdAt_idx_f2cf7716',
        columns: ['merchantId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Settlement',
        index: 'Settlement_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SettlementItem',
        index: 'SettlementItem_merchantId_paymentId_reconciliationId_i_7e764d6f',
        columns: ['merchantId', 'paymentId', 'reconciliationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SettlementItem',
        index: 'SettlementItem_merchantId_settlementId_idx_1a4a89fe',
        columns: ['merchantId', 'settlementId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AuditLog',
        foreignKey: {
          name: 'AuditLog_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Customer',
        foreignKey: {
          name: 'Customer_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'JournalEntry',
        foreignKey: {
          name: 'JournalEntry_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'JournalEntry',
        foreignKey: {
          name: 'JournalEntry_merchantId_paymentId_fkey',
          columns: ['merchantId', 'paymentId'],
          references: { schema: 'public', table: 'Payment', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'LedgerAccount',
        foreignKey: {
          name: 'LedgerAccount_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'LedgerAccount',
        foreignKey: {
          name: 'LedgerAccount_merchantId_merchantProviderId_fkey',
          columns: ['merchantId', 'merchantProviderId'],
          references: {
            schema: 'public',
            table: 'MerchantProvider',
            columns: ['merchantId', 'id'],
          },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'LedgerEntry',
        foreignKey: {
          name: 'LedgerEntry_merchantId_journalEntryId_fkey',
          columns: ['merchantId', 'journalEntryId'],
          references: { schema: 'public', table: 'JournalEntry', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'LedgerEntry',
        foreignKey: {
          name: 'LedgerEntry_merchantId_ledgerAccountId_fkey',
          columns: ['merchantId', 'ledgerAccountId'],
          references: { schema: 'public', table: 'LedgerAccount', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Merchant',
        foreignKey: {
          name: 'Merchant_createdById_fkey',
          columns: ['createdById'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantApiKey',
        foreignKey: {
          name: 'MerchantApiKey_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantInvitation',
        foreignKey: {
          name: 'MerchantInvitation_invitedById_fkey',
          columns: ['invitedById'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantInvitation',
        foreignKey: {
          name: 'MerchantInvitation_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantMember',
        foreignKey: {
          name: 'MerchantMember_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantMember',
        foreignKey: {
          name: 'MerchantMember_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantMember',
        foreignKey: {
          name: 'MerchantMember_merchantInvitationId_fkey',
          columns: ['merchantInvitationId'],
          references: { schema: 'public', table: 'MerchantInvitation', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantProvider',
        foreignKey: {
          name: 'MerchantProvider_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Payment',
        foreignKey: {
          name: 'Payment_customerId_fkey',
          columns: ['customerId'],
          references: { schema: 'public', table: 'Customer', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Payment',
        foreignKey: {
          name: 'Payment_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PaymentAttempt',
        foreignKey: {
          name: 'PaymentAttempt_merchantProviderId_fkey',
          columns: ['merchantProviderId'],
          references: { schema: 'public', table: 'MerchantProvider', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PaymentAttempt',
        foreignKey: {
          name: 'PaymentAttempt_paymentId_fkey',
          columns: ['paymentId'],
          references: { schema: 'public', table: 'Payment', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Reconciliation',
        foreignKey: {
          name: 'Reconciliation_merchantId_paymentId_fkey',
          columns: ['merchantId', 'paymentId'],
          references: { schema: 'public', table: 'Payment', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Refund',
        foreignKey: {
          name: 'Refund_merchantId_paymentId_fkey',
          columns: ['merchantId', 'paymentId'],
          references: { schema: 'public', table: 'Payment', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Settlement',
        foreignKey: {
          name: 'Settlement_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SettlementItem',
        foreignKey: {
          name: 'SettlementItem_merchantId_paymentId_reconciliationId_fkey',
          columns: ['merchantId', 'paymentId', 'reconciliationId'],
          references: {
            schema: 'public',
            table: 'Reconciliation',
            columns: ['merchantId', 'paymentId', 'id'],
          },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SettlementItem',
        foreignKey: {
          name: 'SettlementItem_merchantId_settlementId_fkey',
          columns: ['merchantId', 'settlementId'],
          references: { schema: 'public', table: 'Settlement', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SettlementItem',
        foreignKey: {
          name: 'SettlementItem_merchantId_paymentId_fkey',
          columns: ['merchantId', 'paymentId'],
          references: { schema: 'public', table: 'Payment', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      rawSql({
        id: 'audit.immutable',
        label: 'Prevent changes to audit history',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          { description: 'Prevent changes to audit history', sql: `CREATE FUNCTION public.reject_audit_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;` },
          { description: 'Prevent changes to audit history', sql: `CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE
ON public."AuditLog" FOR EACH STATEMENT EXECUTE FUNCTION public.reject_audit_log_change();` },
        ],
        postcheck: [],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
