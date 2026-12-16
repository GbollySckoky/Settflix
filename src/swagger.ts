import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { PaymentDto } from './modules/payment/presentation/dto/payment.dto.js';

export function createApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Settflix API')
    .setDescription(
      'Account verification, merchant management and team invitations.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config, {
    extraModels: [PaymentDto],
  });
}
