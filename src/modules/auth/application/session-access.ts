import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
@Injectable()
export class SessionAccess {
  constructor(private readonly prisma: PrismaService) {}
  async valid(id: string, issued: number) {
    const user = await this.prisma.db.orm.public.User.whereUnique({ id })
      .select('emailVerified', 'isSuspended', 'sessionsRevokedAt')
      .first();
    return (
      !!user?.emailVerified &&
      !user.isSuspended &&
      (!user.sessionsRevokedAt || issued > user.sessionsRevokedAt.getTime())
    );
  }
}
