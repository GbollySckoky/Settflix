export abstract class TokenIssuer {
  abstract signToken(
    id: string,
    email: string,
    role?: string,
  ): { access_token: string };
}
