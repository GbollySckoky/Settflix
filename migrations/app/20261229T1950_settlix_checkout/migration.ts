#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1284dccddcd268078786f573462b510f2801109b281ac71558d4ef4fcceb60fc/contract';
import startContract from '../../snapshots/1284dccddcd268078786f573462b510f2801109b281ac71558d4ef4fcceb60fc/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8d352ada656fd2f14d4ce84c7703b1fa3c0e6c4f9ac4fc71db053c0f7c565405/contract';
import endContract from '../../snapshots/8d352ada656fd2f14d4ce84c7703b1fa3c0e6c4f9ac4fc71db053c0f7c565405/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'CheckoutSession',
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
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('reference', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('active'),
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
            'CheckoutSession_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'MerchantWebhookEndpoint',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('events', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('secretEncrypted', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ReconciliationItem',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('outcome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reconciliationId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('runId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ReconciliationItem_outcome_check_ae16aa17',
            sql`"outcome" IN ('matched', 'mismatch', 'pending', 'unavailable', 'missing_attempt')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ReconciliationRun',
        columns: [
          col('completedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdById', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('issues', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('matched', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('startedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('RUNNING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('totalItems', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ReconciliationRun_status_check_d236ec7f',
            sql`"status" IN ('RUNNING', 'COMPLETED', 'COMPLETED_WITH_ISSUES', 'FAILED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'RoutingRule',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('gateway', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('method', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('priority', 'int4', {
            notNull: true,
            default: lit(100),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('strategy', 'text', {
            notNull: true,
            default: lit('AUTOMATIC'),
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
            'RoutingRule_currency_check_b264fd08',
            sql`"currency" IN ('NGN', 'USD', 'GHS', 'ZAR', 'KES', 'XOF')`,
          ),
          checkExpression(
            'RoutingRule_gateway_check_d8484d3f',
            sql`"gateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'RoutingRule_method_check_301c1061',
            sql`"method" IN ('card', 'bank', 'applePay', 'ussd', 'mobileMoney', 'bankTransfer')`,
          ),
          checkExpression(
            'RoutingRule_strategy_check_b41a7091',
            sql`"strategy" IN ('AUTOMATIC', 'MANUAL', 'HYBRID')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'WebhookDelivery',
        columns: [
          col('attemptCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deliveredAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('endpointId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('lastAttemptAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('lastError', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nextAttemptAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('responseStatus', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('webhookEventId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'WebhookDelivery_status_check_9b2223f7',
            sql`"status" IN ('PENDING', 'DELIVERED', 'RETRYING', 'FAILED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'WebhookEvent',
        columns: [
          col('dedupeKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('direction', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('eventType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('gateway', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('merchantId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('payload', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('processedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('receivedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('reference', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('RECEIVED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'WebhookEvent_direction_check_fab8ce62',
            sql`"direction" IN ('INCOMING', 'OUTGOING')`,
          ),
          checkExpression(
            'WebhookEvent_gateway_check_d8484d3f',
            sql`"gateway" IN ('paystack', 'flutterwave', 'monnify')`,
          ),
          checkExpression(
            'WebhookEvent_status_check_9eba03e5',
            sql`"status" IN ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED')`,
          ),
        ],
      }),
      this.alterColumnType({
        schema: 'public',
        table: 'LedgerEntry',
        column: 'amount',
        type: 'numeric(16,2)',
        operationClass: 'widening',
      }),
      this.addUnique({
        schema: 'public',
        table: 'CheckoutSession',
        constraint: 'CheckoutSession_merchantId_idempotencyKey_key',
        columns: ['merchantId', 'idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'MerchantWebhookEndpoint',
        constraint: 'MerchantWebhookEndpoint_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ReconciliationRun',
        constraint: 'ReconciliationRun_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'RoutingRule',
        constraint: 'RoutingRule_merchantId_name_key',
        columns: ['merchantId', 'name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'WebhookDelivery',
        constraint: 'WebhookDelivery_webhookEventId_endpointId_key',
        columns: ['webhookEventId', 'endpointId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'WebhookEvent',
        constraint: 'WebhookEvent_merchantId_dedupeKey_key',
        columns: ['merchantId', 'dedupeKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'WebhookEvent',
        constraint: 'WebhookEvent_merchantId_id_key',
        columns: ['merchantId', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CheckoutSession',
        index: 'CheckoutSession_merchantId_expiresAt_idx_caeececb',
        columns: ['merchantId', 'expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CheckoutSession',
        index: 'CheckoutSession_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantWebhookEndpoint',
        index: 'MerchantWebhookEndpoint_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'MerchantWebhookEndpoint',
        index: 'MerchantWebhookEndpoint_merchantId_isActive_idx_4fb4ecff',
        columns: ['merchantId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationItem',
        index: 'ReconciliationItem_merchantId_outcome_createdAt_idx_f5b4bb62',
        columns: ['merchantId', 'outcome', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationItem',
        index: 'ReconciliationItem_merchantId_paymentId_reconciliation_7e764d6f',
        columns: ['merchantId', 'paymentId', 'reconciliationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationItem',
        index: 'ReconciliationItem_merchantId_runId_idx_812e4680',
        columns: ['merchantId', 'runId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationRun',
        index: 'ReconciliationRun_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationRun',
        index: 'ReconciliationRun_merchantId_startedAt_idx_3afd2ffb',
        columns: ['merchantId', 'startedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ReconciliationRun',
        index: 'ReconciliationRun_merchantId_status_startedAt_idx_899ffed4',
        columns: ['merchantId', 'status', 'startedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RoutingRule',
        index: 'RoutingRule_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RoutingRule',
        index: 'RoutingRule_merchantId_isActive_priority_idx_30b20bbd',
        columns: ['merchantId', 'isActive', 'priority'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_merchantId_endpointId_idx_b8a55a60',
        columns: ['merchantId', 'endpointId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_merchantId_status_nextAttemptAt_idx_2363fa2a',
        columns: ['merchantId', 'status', 'nextAttemptAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookDelivery',
        index: 'WebhookDelivery_merchantId_webhookEventId_idx_73a1d27a',
        columns: ['merchantId', 'webhookEventId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEvent',
        index: 'WebhookEvent_merchantId_direction_receivedAt_idx_11143e97',
        columns: ['merchantId', 'direction', 'receivedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEvent',
        index: 'WebhookEvent_merchantId_idx_ee13c67b',
        columns: ['merchantId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WebhookEvent',
        index: 'WebhookEvent_merchantId_status_receivedAt_idx_6de4e9a7',
        columns: ['merchantId', 'status', 'receivedAt'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CheckoutSession',
        foreignKey: {
          name: 'CheckoutSession_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'MerchantWebhookEndpoint',
        foreignKey: {
          name: 'MerchantWebhookEndpoint_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ReconciliationItem',
        foreignKey: {
          name: 'ReconciliationItem_merchantId_paymentId_reconciliationId_fkey',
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
        table: 'ReconciliationItem',
        foreignKey: {
          name: 'ReconciliationItem_merchantId_runId_fkey',
          columns: ['merchantId', 'runId'],
          references: {
            schema: 'public',
            table: 'ReconciliationRun',
            columns: ['merchantId', 'id'],
          },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ReconciliationRun',
        foreignKey: {
          name: 'ReconciliationRun_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RoutingRule',
        foreignKey: {
          name: 'RoutingRule_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookDelivery',
        foreignKey: {
          name: 'WebhookDelivery_merchantId_endpointId_fkey',
          columns: ['merchantId', 'endpointId'],
          references: {
            schema: 'public',
            table: 'MerchantWebhookEndpoint',
            columns: ['merchantId', 'id'],
          },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookDelivery',
        foreignKey: {
          name: 'WebhookDelivery_merchantId_webhookEventId_fkey',
          columns: ['merchantId', 'webhookEventId'],
          references: { schema: 'public', table: 'WebhookEvent', columns: ['merchantId', 'id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'WebhookEvent',
        foreignKey: {
          name: 'WebhookEvent_merchantId_fkey',
          columns: ['merchantId'],
          references: { schema: 'public', table: 'Merchant', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
