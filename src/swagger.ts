import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import {
  CustomerEmailDto,
  CustomerFiltersDto,
} from './modules/customer/presentation/dto/customer.dto.js';
import { PaymentDto } from './modules/payment/presentation/dto/payment.dto.js';

export function createApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Settflix API')
    .setDescription(
      'Account verification, merchant management, customers and team invitations.',
    )
    .setVersion('1.0')
    .addTag('Customers', 'Manage customers within a merchant account.')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config, {
    extraModels: [PaymentDto, CustomerEmailDto, CustomerFiltersDto],
  });
}
