import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import { AuthCrypto } from '../ports/auth-crypto.js';
import { TokenIssuer } from '../ports/token.js';

// Use case — coordinates business operations
// Use case: is where we implemrnt the logic
@Injectable()
export class LoginUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly crypto: AuthCrypto,
    private readonly tokens: TokenIssuer,
  ) {}
  async execute(dto: { email: string; passwordHash: string }) {
    const user = await this.users.findForLogin(dto.email.toLowerCase());
    if (!user) throw new UnauthorizedException('Invalid credentials');
    if (
      !(await this.crypto.matchesPassword(dto.passwordHash, user.passwordHash))
    )
      throw new UnauthorizedException('Invalid credentials');
    if (user.isSuspended) throw new ForbiddenException('Account suspended');
    if (!user.emailVerified)
      throw new ForbiddenException('Verify your email first');
    return {
      message: 'Login successful',
      ...this.tokens.signToken(user.id, user.email),
    };
  }
}
