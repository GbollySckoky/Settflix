import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ExtractJwt } from 'passport-jwt';
import type { Request } from 'express';
import { AdminAuthService } from '../application/admin-auth.service.js';

@Injectable()
export class AdminJwtGuard implements CanActivate {
  constructor(private readonly auth: AdminAuthService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user: { userId: string } }>();
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    if (!token) throw new UnauthorizedException();
    req.user = { userId: await this.auth.verify(token) };
    return true;
  }
}
