import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import {
  CustomerEmailDto,
  CustomerFiltersDto,
} from './modules/customer/presentation/dto/customer.dto.js';
import { PaymentDto } from './modules/payment/presentation/dto/payment.dto.js';

export function createApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Settlix API')
    .setDescription(
      [
        'Payment Orchestration & Reconciliation Engine',
        '### Try guest checkout',
        '1. Use **Authorize** with a merchant owner or admin access token. Create a checkout session with the order details.',
        '2. Copy `data.checkoutToken` into the **initialize** request body along with the guest’s customer details and choose a payment method. Omit `paymentGateway` for automatic routing. Guests do not need an account.',
        '3. Open `data.checkoutUrl` to pay. Use **verify** to query the provider or **status** to read the last saved result.',
        'Use test credentials when exploring checkout. Initialization and refunds contact the configured gateway.',
      ].join('\n\n'),
    )
    .setVersion('1.0')
    .addTag(
      'Health',
      'Liveness, readiness and restricted infrastructure diagnostics',
    )
    .addTag('Auth', 'Authentication and account management')
    .addTag(
      'Settlix Admin',
      'Platform dashboard and merchant checkout controls for authorized staff',
    )
    .addTag('Merchants', 'Merchant management')
    .addTag('Customers', 'Read-only customer records from guest checkout')
    .addTag('Merchant providers', 'Payment gateway management')
    .addTag(
      'Payments',
      'Guest checkout, gateway verification and merchant transaction history',
    )
    .addTag('Webhooks', 'Signed payment notifications from payment gateways')
    .addTag(
      'Reconciliation',
      'Compare merchant payments with gateway records and review discrepancies',
    )
    .addTag('Settlements', 'Track expected and merchant-reported receipts')
    .addTag(
      'Refunds',
      'Full and partial refunds through the original payment gateway',
    )
    .addTag(
      'Audit logs',
      'Owner-only history of committed merchant and payment changes',
    )
    .addTag('Ledger', 'Financial ledger management')
    .addTag('Settlix Admin Auth', 'Staff dashboard sign-in and identity')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Use the token from POST /admin/auth/login.',
      },
      'adminBearer',
    )
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description:
        'Paste the merchant access token without the Bearer prefix. Guest checkout tokens go in the request body.',
    })
    .build();
  return SwaggerModule.createDocument(app, config, {
    extraModels: [PaymentDto, CustomerEmailDto, CustomerFiltersDto],
  });
}
