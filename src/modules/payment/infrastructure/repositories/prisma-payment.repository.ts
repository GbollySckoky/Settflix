import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { VerifyPayment } from '../../domain/entities/payment.entity.js';
import { PaymentStatus } from '../../domain/enum/payment-status.js';
import { PaymentRepository } from '../../domain/repository/payment.repository.js';

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async hasSuccessfulPayment({
    reference,
    customerId,
    merchantId,
  }: VerifyPayment) {
    if (!reference || !customerId || !merchantId) return false;

    const { Payment, Customer } = this.prisma.db.orm.public;
    const payment = await Payment.where({
      reference,
      customerId,
      merchantId,
      status: PaymentStatus.Success,
    })
      .select('id')
      .first();
    if (!payment) return false;

    // Payment has separate foreign keys for the customer and the merchant.
    const customer = await Customer.where({ id: customerId, merchantId })
      .select('id')
      .first();
    return customer != null;
  }
}
