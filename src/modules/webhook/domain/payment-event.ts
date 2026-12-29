import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';
export interface PaymentEvent {
  gateway: PaymentGateway;
  reference: string;
  eventType: string;
  providerReference?: string;
  webhookEventId?: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return value as Record<string, unknown>;
}
export function paymentEvent(
  gateway: PaymentGateway,
  payload: unknown,
): PaymentEvent | null {
  const body = record(payload);
  if (!body) throw new Error('Invalid event');
  const data = record(body.data);
  let reference: unknown;
  let providerReference: unknown;
  let eventType = '';
  switch (gateway) {
    case PaymentGateway.PAYSTACK:
      if (body.event !== 'charge.success') return null;
      eventType = 'charge.success';
      reference = data?.reference;
      break;
    case PaymentGateway.FLUTTERWAVE:
      if ((body.event ?? body.type) !== 'charge.completed') return null;
      eventType = 'charge.completed';
      reference = data?.tx_ref ?? data?.reference;
      break;
    case PaymentGateway.MONNIFY: {
      if (body.eventType !== 'SUCCESSFUL_TRANSACTION') return null;
      eventType = 'SUCCESSFUL_TRANSACTION';
      const info = record(body.eventData);
      reference = info?.paymentReference;
      providerReference = info?.transactionReference;
      if (
        typeof providerReference !== 'string' ||
        !providerReference.trim() ||
        providerReference.length > 256
      )
        throw new Error('Invalid transaction reference');
      break;
    }
  }
  if (
    typeof reference !== 'string' ||
    !reference.trim() ||
    reference.length > 256
  )
    throw new Error('Invalid reference');
  return typeof providerReference === 'string'
    ? { gateway, reference, eventType, providerReference }
    : { gateway, reference, eventType };
}
