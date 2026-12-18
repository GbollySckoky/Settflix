import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { VerifyPaymentUseCase } from '../../payment/application/use-cases/verify-payment.use-case.js';
import type { PaymentEvent } from '../domain/payment-event.js';
@Injectable()
export class ProcessWebhook {
  constructor(private readonly verify: VerifyPaymentUseCase) {}
  async execute({ gateway, reference, providerReference }: PaymentEvent) {
    const result = await this.verify.fromWebhook(
      gateway,
      reference,
      providerReference,
    );
    // A gateway may notify us before its verification API reflects the charge.
    if (result?.status === 'pending')
      throw new ServiceUnavailableException('Payment verification pending');
  }
}
