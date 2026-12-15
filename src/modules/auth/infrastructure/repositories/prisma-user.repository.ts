import { Injectable, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { UserRepository } from '../../domain/repositories/user.repository.js';
import type { NewUser } from '../../domain/entities/user.entity.js';

// It queries the database using Prisma ORM to perform operations related to users.
// It implements the UserRepository interface, providing concrete implementations for creating users, finding users for login and verification, and setting verification attempts.
// NOTE: It doesn't care whether the password is correct or whether the login succeeds.
@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewUser) {
    try {
      const { firstName, lastName } =
        await this.prisma.db.orm.public.User.create(data);
      return { firstName, lastName };
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException('Email already in use');
      throw error;
    }
  }

  async findForLogin(email: string) {
    return (
      (await this.prisma.db.orm.public.User.whereUnique({ email })
        .select('id', 'email', 'passwordHash')
        .first()) ?? null
    );
  }

  async findForVerification(email: string) {
    return (
      (await this.prisma.db.orm.public.User.whereUnique({ email })
        .select(
          'id',
          'email',
          'verificationCode',
          'verificationCodeExpiresAt',
          'verificationAttempts',
        )
        .first()) ?? null
    );
  }

  async setVerificationAttempts(email: string, verificationAttempts: number) {
    await this.prisma.db.orm.public.User.whereUnique({ email }).update({
      verificationAttempts,
    });
  }
}
