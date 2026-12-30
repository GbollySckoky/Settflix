import {
  BadGatewayException,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PaymentMethod } from '../../payment/domain/enum/payment-method.js';
import type { PaymentCurrency } from '../../payment/domain/enum/payment-currency.js';

export function invalid(): never {
  throw new BadGatewayException('Unexpected gateway response');
}
export function field(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) invalid();
  return value;
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
export function url(value: unknown, allowLoopbackHttp = false) {
  const link = field(value);
  if (!URL.canParse(link)) invalid();
  const parsed = new URL(link);
  const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  const isAllowedLoopbackHttp =
    allowLoopbackHttp &&
    parsed.protocol === 'http:' &&
    loopbackHosts.has(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isAllowedLoopbackHttp) invalid();
  return link;
}
export { minor } from '../domain/amount.js';
export abstract class GatewayHttp {
  private readonly logger = new Logger(GatewayHttp.name);
  constructor(protected readonly config: ConfigService) {}
  protected abstract channels: Partial<Record<PaymentMethod, string>>;
  protected abstract keys: string[];
  protected setting(name: string) {
    const value = this.config.get<string>(name)?.trim();
    if (!value)
      throw new ServiceUnavailableException(
        'Gateway configuration missing: ' + name,
      );
    return value;
  }
  protected get redirect() {
    return url(
      this.setting('PAYMENT_REDIRECT_URL'),
      this.config.get<string>('ALLOW_LOCAL_HTTP_REDIRECTS')?.trim() === 'true',
    );
  }
  protected logRejectedProviderResponse(
    provider: string,
    operation: string,
    response: Record<string, unknown>,
    checks: Record<string, boolean> = {},
  ) {
    const data = response.data;
    const dataKeys =
      data && typeof data === 'object' && !Array.isArray(data)
        ? Object.keys(data)
        : [];
    const message =
      typeof response.message === 'string'
        ? response.message
            .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
            .replace(/\+?\d[\d\s().-]{6,}\d/g, '[phone]')
            .replace(/https?:\/\/\S+/gi, '[url]')
            .slice(0, 240)
        : undefined;
    this.logger.warn(
      JSON.stringify({
        event: 'payment_gateway_response_rejected',
        provider,
        operation,
        providerStatus:
          typeof response.status === 'string' ||
          typeof response.status === 'boolean'
            ? response.status
            : typeof response.status,
        providerMessage: message,
        responseFields: Object.keys(response),
        dataFields: dataKeys,
        ...checks,
      }),
    );
  }
  validate(method: PaymentMethod, currency: PaymentCurrency) {
    if (!this.channels[method] || currency === 'XOF')
      throw new BadRequestException('Unsupported payment method or currency');
    for (const key of this.keys) this.setting(key);
    void this.redirect;
  }
  protected async request(
    endpoint: string,
    authorization: string,
    body?: object,
  ) {
    try {
      const res = await fetch(endpoint, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
      });
      if (!res.ok) throw new BadGatewayException();
      return object(await res.json());
    } catch {
      throw new BadGatewayException('Could not confirm gateway response');
    }
  }
}

export function identifier(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
    return String(value);
  return field(value);
}
export function refundResult(
  id: unknown,
  status: unknown,
  processed: string[],
  failed: string[],
) {
  const state = field(status).toLowerCase();
  return {
    providerRefundId: identifier(id),
    status: processed.includes(state)
      ? ('processed' as const)
      : failed.includes(state)
        ? ('failed' as const)
        : ('pending' as const),
  };
}
