import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { ConfigService } from '@nestjs/config';

function key(config: ConfigService) {
  const configured = config.get<string>('WEBHOOK_ENCRYPTION_KEY')?.trim();
  return createHash('sha256')
    .update(configured || config.getOrThrow<string>('JWT_SECRET_KEY'))
    .update('settlix.webhook-secret.v1')
    .digest();
}
export function encryptWebhookSecret(config: ConfigService, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(config), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString('base64url'))
    .join('.');
}
export function decryptWebhookSecret(config: ConfigService, value: string) {
  const [iv, tag, encrypted] = value
    .split('.')
    .map((part) => Buffer.from(part, 'base64url'));
  if (!iv || !tag || !encrypted)
    throw new Error('Invalid webhook secret ciphertext');
  const decipher = createDecipheriv('aes-256-gcm', key(config), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}
