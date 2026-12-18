import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IncomingHttpHeaders } from 'node:http';
import { PaymentGateway } from '../../payment/domain/enum/payment-gateway.js';

function equal(expected: string, actual: unknown) {
  if (typeof actual !== 'string' || !actual) return false;
  const a = Buffer.from(expected),
    b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}

function paystackSigned(secret: string, header: unknown, body: Buffer) {
  if (typeof header !== 'string') return false;
  const parts = header.split(',').map((p) => p.trim());
  const times = parts.filter((p) => p.startsWith('t='));
  if (times.length !== 1) return false;
  const time = times[0].slice(2);
  if (
    !/^\d+$/.test(time) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(time)) > 300
  )
    return false;
  const expected = createHmac('sha512', secret)
    .update(time + '.')
    .update(body)
    .digest('hex');
  return parts.some((part) =>
    equal(expected, /^v1=whk_[^:]+:([0-9a-f]{128})$/.exec(part)?.[1]),
  );
}

@Injectable()
export class WebhookSignature {
  constructor(private readonly config: ConfigService) {}
  private secret(key: string) {
    const value = this.config.get<string>(key)?.trim();
    if (!value)
      throw new ServiceUnavailableException('Webhook secret not configured');
    return value;
  }
  check(gateway: PaymentGateway, headers: IncomingHttpHeaders, body: Buffer) {
    let valid = false;
    switch (gateway) {
      case PaymentGateway.PAYSTACK: {
        const signing = this.config
          .get<string>('PAYSTACK_WEBHOOK_SECRET')
          ?.trim();
        valid = signing
          ? paystackSigned(signing, headers['paystack-signature'], body)
          : equal(
              createHmac('sha512', this.secret('PAYSTACK_SECRET_KEY'))
                .update(body)
                .digest('hex'),
              headers['x-paystack-signature'],
            );
        break;
      }
      case PaymentGateway.MONNIFY:
        valid = equal(
          createHmac('sha512', this.secret('MONNIFY_SECRET_KEY'))
            .update(body)
            .digest('hex'),
          headers['monnify-signature'],
        );
        break;
      case PaymentGateway.FLUTTERWAVE: {
        const secret = this.secret('FLUTTERWAVE_WEBHOOK_SECRET');
        valid =
          this.config.get('FLUTTERWAVE_WEBHOOK_MODE') === 'hmac'
            ? equal(
                createHmac('sha256', secret).update(body).digest('base64'),
                headers['flutterwave-signature'],
              )
            : equal(secret, headers['verif-hash']);
        break;
      }
    }
    if (!valid) throw new UnauthorizedException('Invalid webhook signature');
  }
}
