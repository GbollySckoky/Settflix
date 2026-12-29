import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiKeyService } from '../application/api-key.service.js';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: ApiKeyService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{
      params: { merchantId?: string };
      headers: Record<string, string | string[] | undefined>;
      apiKey?: { id: string; merchantId: string; createdById: string };
    }>();
    const merchantId = request.params.merchantId;
    const header = request.headers['x-api-key'];
    const token = Array.isArray(header) ? header[0] : header;
    if (!merchantId || !token)
      throw new UnauthorizedException('Valid x-api-key is required');
    const apiKey = await this.keys.authenticate(merchantId, token);
    if (!apiKey) throw new UnauthorizedException('Invalid or expired API key');
    request.apiKey = apiKey;
    return true;
  }
}
