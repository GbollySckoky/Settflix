// JWT.STATEGY.TS
// DEFINES THE STRATEGY FOR HOW AUTHENTICATION SHOULE BE IMPLEMENTED IN THIS PROJECT/ APP
//  JWT AUTHENTICATION IS A METHOD OF AUTHENTICATION THAT USES JSON WEB TOKENS (JWT) TO
// VERIFY THE IDENTITY OF USERS AND GRANT THEM ACCESS TO RESOURCES.
//  IT IS A SECURE AND SCALABLE WAY TO HANDLE AUTHENTICATION IN MODERN WEB APPLICATIONS,
// PARTICULARLY IN SINGLE-PAGE APPLICATIONS (SPAS) AND MOBILE APPS.
//  JWT AUTHENTICATION INVOLVES GENERATING A TOKEN ON THE SERVER-SIDE WHEN A USER LOGS IN, WHICH IS THEN SENT TO THE CLIENT AND STORED (USUALLY IN LOCAL STORAGE OR COOKIES).
//  FOR SUBSEQUENT REQUESTS, THE CLIENT SENDS THIS TOKEN BACK TO THE SERVER, WHERE IT IS VERIFIED TO GRANT ACCESS TO PROTECTED RESOURCES.

import { SessionAccess } from '../../application/session-access.js';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';

/**
 * PASSPORT STRATEGY FOR JWT AUTHENTICATION
 *  IT EXTRACTS THE JWT TOKEN FROM THE AUTHORIZATION HEADER OF THE REQUEST,
 *  VERIFIES IT USING THE SECRET KEY, AND THEN PROVIDES THE PAYLOAD TO THE REQUEST HANDLER.
 *  THIS STRATEGY IS USED IN CONJUNCTION WITH GUARDS TO PROTECT ROUTES THAT REQUIRE AUTHENTICATION.
 */

/**
 * 3. Strategies
A strategy defines how authentication should be performed.

In NestJS, strategies are commonly implemented using Passport.js through @nestjs/passport.

You can have different authentication strategies depending on how users or external applications access your platform.
Strategy	Authentication method
Local strategy	Email and password
JWT strategy	JSON Web Token
Google strategy	Google OAuth
API key strategy	Merchant API key

For Settlix, a merchant dashboard might use JWT authentication, while an external merchant application might authenticate using an API key.
 */

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly sessions: SessionAccess,
  ) {
    super({
      // Extracts the JWT from the incoming request header.
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      // Ensures expired tokens are rejected.
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET_KEY'),
    });
  }

  async validate(payload: {
    sub: string;
    email: string;
    iat: number;
    issuedAtMs?: number;
  }) {
    if (!payload.sub || typeof payload.sub !== 'string')
      throw new UnauthorizedException();
    if (
      !(await this.sessions.valid(
        payload.sub,
        payload.issuedAtMs ?? payload.iat * 1000,
      ))
    )
      throw new UnauthorizedException();
    return { userId: payload.sub, email: payload.email };
  }
}
