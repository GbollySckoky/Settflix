import { Test } from '@nestjs/testing';
import { BadGatewayException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { ReconciliationService } from './reconciliation.service.js';
import { ReconciliationRepository } from '../domain/reconciliation.js';
import { GatewayResolver } from '../../gateway/application/gateway-resolver.service.js';
import { PaymentRepository } from '../../payment/domain/repository/payment.repository.js';
import { PaymentAttemptRepository } from '../../payment/domain/repository/payment-attempt.repository.js';
import { PaymentAccess } from '../../payment/application/payment-access.js';
const success = {
  status: 'success',
  minorAmount: 1234,
  currency: 'NGN',
  reference: 'attempt',
};
it.each([
  ['matched', success],
  ['mismatch', { ...success, minorAmount: 1233 }],
  ['mismatch', { ...success, currency: 'USD' }],
  ['mismatch', { ...success, reference: 'other' }],
  ['mismatch', { status: 'failed' }],
  ['pending', { status: 'pending' }],
  ['unavailable', null],
  ['missing_attempt', undefined],
] as const)(
  'records %s for %j without modifying payment status',
  async (outcome, response) => {
    const check = vi.fn();
    const verify = vi.fn().mockResolvedValue(response);
    if (response === null) verify.mockRejectedValue(new BadGatewayException());
    const payment = {
      id: 'p',
      merchantId: 'm',
      paymentGateway: 'paystack',
      amount: '12.34',
      currency: 'NGN',
      status: 'success',
    };
    const getTransactionDetails = vi.fn().mockResolvedValue(payment);
    const getLatestPaymentAttempt = vi
      .fn()
      .mockResolvedValue(
        response === undefined
          ? null
          : {
              reference: 'attempt',
              status: 'success',
              paymentGateway: 'paystack',
            },
      );
    const save = vi.fn((x) => x);
    const module = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        { provide: PaymentAccess, useValue: { check } },
        { provide: PaymentRepository, useValue: { getTransactionDetails } },
        {
          provide: PaymentAttemptRepository,
          useValue: { getLatestPaymentAttempt },
        },
        { provide: GatewayResolver, useValue: { resolve: () => ({ verify }) } },
        { provide: ReconciliationRepository, useValue: { save } },
      ],
    }).compile();
    try {
      const result = await module
        .get(ReconciliationService)
        .run('actor', 'm', 'p');
      expect(result).toMatchObject({
        outcome,
        merchantId: 'm',
        paymentId: 'p',
        checkedById: 'actor',
      });
      expect(check).toHaveBeenCalledBefore(getTransactionDetails);
      expect(getTransactionDetails).toHaveBeenCalledWith('m', 'p');
      expect(getLatestPaymentAttempt).toHaveBeenCalledWith('m', 'p');
      if (response === undefined) expect(verify).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  },
);
