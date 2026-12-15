import { Injectable } from '@nestjs/common';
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
    const user = await this.users.findForLogin(dto.email);
    if (!user) throw new Error('User not found');
    if (
      !(await this.crypto.matchesPassword(dto.passwordHash, user.passwordHash))
    )
      throw new Error('Invalid password');
    return {
      message: 'Login successful',
      ...this.tokens.signToken(user.id, user.email),
    };
  }
}
