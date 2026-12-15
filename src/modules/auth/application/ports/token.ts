export abstract class TokenIssuer {
  abstract signToken(id: string, email: string): { access_token: string };
}
