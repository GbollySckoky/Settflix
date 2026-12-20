import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { UserRepository } from '../../auth/domain/repositories/user.repository.js';
import { AuthCrypto } from '../../auth/application/ports/auth-crypto.js';
import { AdminRepository } from '../domain/admin.repository.js';

const audience = 'settlix-admin';
const issuer = 'settlix-staff-auth';
const ttl = 900;
// Keep the password comparison cost for unknown accounts.
const dummyHash =
  '$2b$10$JOAHyZJQPudp3Xlk.Di17eNF0qS8tDzRI/.3Z3upkHb05Ce.iTPFq';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly admins: AdminRepository,
    private readonly crypto: AuthCrypto,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}
  private signingKey() {
    const key = this.config.get<string>('ADMIN_JWT_SECRET_KEY');
    if (
      !key ||
      key.trim().length < 32 ||
      key === this.config.get('JWT_SECRET_KEY')
    )
      throw new ServiceUnavailableException(
        'Staff authentication is unavailable',
      );
    return key;
  }
  async login(email: string, password: string) {
    const secret = this.signingKey();
    const user = await this.users.findForLogin(email.toLowerCase());
    const matches = await this.crypto.matchesPassword(
      password,
      user?.passwordHash ?? dummyHash,
    );
    const role =
      matches && user?.emailVerified
        ? await this.admins.activeRole(user.id)
        : null;
    if (!user || !role)
      throw new UnauthorizedException('Invalid staff credentials');
    const access_token = await this.jwt.signAsync(
      { sub: user.id },
      { secret, algorithm: 'HS256', issuer, audience, expiresIn: ttl },
    );
    return { access_token, expiresIn: ttl, role };
  }
  async verify(token: string) {
    const secret = this.signingKey();
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; exp: number }>(
        token,
        { secret, algorithms: ['HS256'], issuer, audience },
      );
      if (!isUUID(payload.sub) || !Number.isInteger(payload.exp))
        throw new UnauthorizedException();
      return payload.sub;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
