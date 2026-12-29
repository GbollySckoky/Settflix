import { configuredMailModule } from '../../infrastructure/mail/mail.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { VerifyPaymentUseCase } from './application/use-cases/verify-payment.use-case.js';
import { PaymentAccess } from './application/payment-access.js';
import { GetTransactionsUseCase } from './application/use-cases/get-transactions.use-case.js';
import { GetPaymentStatusUseCase } from './application/use-cases/get-payment-status.use-case.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { createHmac } from 'node:crypto';
import { CustomerModule } from '../customer/customer.module.js';
import { CheckoutSessionService } from './application/use-cases/create-checkout-session.use-case.js';
import { GetPaymentUseCase } from './application/use-cases/get-payment.use-case.js';
import { MerchantModule } from '../merchant/merchant.module.js';
import { MerchantProviderModule } from '../merchantProvider/merchant-provider.module.js';
import { InitializePaymentUseCase } from './application/use-cases/initialize-payment.use-case.js';
import { PaymentController } from './presentation/controller/payment.controller.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { PaymentAttemptRepository } from './domain/repository/payment-attempt.repository.js';
import { PaymentRepository } from './domain/repository/payment.repository.js';
import { PrismaPaymentAttemptRepository } from './infrastructure/repositories/prisma-payment-attempt.repository.js';
import { PrismaPaymentRepository } from './infrastructure/repositories/prisma-payment.repository.js';
import { ApiKeyModule } from '../api-key/api-key.module.js';

@Module({
  imports: [
    configuredMailModule,
    GatewayModule,
    CustomerModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: createHmac(
          'sha256',
          config.getOrThrow<string>('JWT_SECRET_KEY'),
        )
          .update('settlix.checkout.v1')
          .digest(),
      }),
    }),
    PrismaModule,
    MerchantModule,
    MerchantProviderModule,
    ApiKeyModule,
  ],
  controllers: [PaymentController],
  providers: [
    VerifyPaymentUseCase,
    PaymentAccess,
    GetTransactionsUseCase,
    GetPaymentStatusUseCase,
    CheckoutSessionService,
    GetPaymentUseCase,
    InitializePaymentUseCase,
    { provide: PaymentRepository, useClass: PrismaPaymentRepository },
    {
      provide: PaymentAttemptRepository,
      useClass: PrismaPaymentAttemptRepository,
    },
  ],
  exports: [
    PaymentAccess,
    VerifyPaymentUseCase,
    PaymentRepository,
    PaymentAttemptRepository,
  ],
})
export class PaymentModule {}
