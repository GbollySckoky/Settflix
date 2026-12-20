import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { compare } from 'bcrypt';
import { AdminRepository } from '../domain/admin.repository.js';

const audience = 'settlix-admin';
const issuer = 'settlix-staff-auth-v2';
const ttl = 900;
// Keep the password comparison cost for unknown accounts.
const dummyHash =
  '$2b$10$JOAHyZJQPudp3Xlk.Di17eNF0qS8tDzRI/.3Z3upkHb05Ce.iTPFq';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly admins: AdminRepository,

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
    const staff = await this.admins.staffLogin(email.toLowerCase());
    const matches = await compare(password, staff?.passwordHash ?? dummyHash);
    if (
      !staff?.passwordHash ||
      !matches ||
      !staff.emailVerified ||
      !staff.isActive
    )
      throw new UnauthorizedException('Invalid staff credentials');
    const access_token = await this.jwt.signAsync(
      { sub: staff.id, version: staff.updatedAt.getTime() },
      { secret, algorithm: 'HS256', issuer, audience, expiresIn: ttl },
    );
    return { access_token, expiresIn: ttl, role: staff.role };
  }
  async verify(token: string) {
    const secret = this.signingKey();
    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        exp: number;
        version: number;
      }>(token, { secret, algorithms: ['HS256'], issuer, audience });
      if (!isUUID(payload.sub) || !Number.isInteger(payload.exp))
        throw new UnauthorizedException();
      return { adminId: payload.sub, version: payload.version };
    } catch {
      throw new UnauthorizedException();
    }
  }
}
