import { BadGatewayException } from '@nestjs/common';
export function minor(value: unknown) {
  const raw = String(value);
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))
    throw new BadGatewayException('Invalid gateway amount');
  const [whole, fraction = ''] = raw.split('.');
  return Number(whole + fraction.padEnd(2, '0'));
}
