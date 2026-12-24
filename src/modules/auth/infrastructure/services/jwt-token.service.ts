import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenIssuer } from '../../application/ports/token.js';

@Injectable()
export class JwtTokenService extends TokenIssuer {
  constructor(private readonly jwt: JwtService) {
    super();
  }
  signToken(id: string, email: string) {
    return {
      access_token: this.jwt.sign({ sub: id, email, issuedAtMs: Date.now() }),
    };
  }
}
