import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { PaymentAttemptRepository } from './domain/repository/payment-attempt.repository.js';
import { PaymentRepository } from './domain/repository/payment.repository.js';
import { PrismaPaymentAttemptRepository } from './infrastructure/repositories/prisma-payment-attempt.repository.js';
import { PrismaPaymentRepository } from './infrastructure/repositories/prisma-payment.repository.js';

@Module({
  imports: [PrismaModule],
  providers: [
    { provide: PaymentRepository, useClass: PrismaPaymentRepository },
    {
      provide: PaymentAttemptRepository,
      useClass: PrismaPaymentAttemptRepository,
    },
  ],
  exports: [PaymentRepository, PaymentAttemptRepository],
})
export class PaymentModule {};
