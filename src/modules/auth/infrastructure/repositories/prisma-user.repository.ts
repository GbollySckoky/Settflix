import {
  BadRequestException,
  Injectable,
  ConflictException,
} from '@nestjs/common';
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

  async existsById(id: string): Promise<boolean> {
    const user = await this.prisma.db.orm.public.User.whereUnique({ id })
      .select('id')
      .first();
    return user != null;
  }

  async create(data: NewUser, invitationHash?: string) {
    try {
      const { firstName, lastName } = await this.prisma.db.transaction(
        async (tx) => {
          const { MerchantInvitation, User } = tx.orm.public;
          if (invitationHash) {
            const invite = await MerchantInvitation.whereUnique({
              tokenHash: invitationHash,
            })
              .forUpdate()
              .first();
            if (
              !invite ||
              invite.status !== 'PENDING' ||
              invite.email !== data.email ||
              invite.expiresAt.getTime() <= Date.now() ||
              invite.role === 'OWNER'
            )
              throw new BadRequestException('Invalid or expired invitation');
          }
          return User.create({
            ...data,
            firstMerchantEligible: !invitationHash,
          });
        },
      );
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
        .select('id', 'email', 'passwordHash', 'emailVerified', 'isSuspended')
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

  async replaceVerificationCode(
    id: string,
    verificationCode: string,
    verificationCodeExpiresAt: Date,
  ) {
    const cutoff = new Date(verificationCodeExpiresAt.getTime() - 60000);
    const count = await this.prisma.db.orm.public.User.where({
      id,
      emailVerified: false,
      isSuspended: false,
    })
      .where((u) => u.verificationCodeExpiresAt.lt(cutoff))
      .updateAndCount({
        verificationCode,
        verificationCodeExpiresAt,
        verificationAttempts: 0,
      });
    return count === 1;
  }

  async verifyEmail(id: string, verificationCode: string) {
    const count = await this.prisma.db.orm.public.User.where({
      id,
      verificationCode,
      emailVerified: false,
      isSuspended: false,
    })
      .where((u) => u.verificationCodeExpiresAt.gt(new Date()))
      .updateAndCount({
        emailVerified: true,
        verificationCode: '',
        verificationAttempts: 0,
        verificationCodeExpiresAt: new Date(),
      });
    return count === 1;
  }

  async setVerificationAttempts(email: string, verificationAttempts: number) {
    await this.prisma.db.orm.public.User.whereUnique({ email }).update({
      verificationAttempts,
    });
  }
}
