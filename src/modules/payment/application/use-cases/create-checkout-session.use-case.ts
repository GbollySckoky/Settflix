import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MerchantRole } from '../../../merchant/domain/enum/merchant.role.js';
import { MerchantRepository } from '../../../merchant/domain/repository/merchant.repository.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { isDeepStrictEqual } from 'node:util';
import { isUniqueViolation } from '../../../../infrastructure/database/unique-violation.js';
import { minor } from '../../../gateway/domain/amount.js';

import type { InitializePayment } from '../../domain/entities/payment.entity.js';

type Order = Omit<
  InitializePayment,
  'customerId' | 'paymentGateway' | 'paymentMethod'
>;
const audience = 'settlix-guest-checkout-v3';

@Injectable()
export class CheckoutSessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly merchants: MerchantRepository,
    private readonly prisma: PrismaService,
  ) {}
  async create(
    userId: string,
    merchantId: string,
    input: Omit<Order, 'merchantId'>,
  ) {
    const role = await this.merchants.getMemberRole(userId, merchantId);
    if (role !== MerchantRole.OWNER && role !== MerchantRole.ADMIN)
      throw new ForbiddenException(
        'Insufficient permissions to create checkout sessions',
      );
    return this.issue(userId, merchantId, input);
  }
  async createForApiKey(
    createdById: string,
    merchantId: string,
    input: Omit<Order, 'merchantId'>,
  ) {
    return this.issue(createdById, merchantId, input);
  }

  private async issue(
    createdById: string,
    merchantId: string,
    input: Omit<Order, 'merchantId'>,
  ) {
    const existing = await this.prisma.db.orm.public.CheckoutSession.where({
      merchantId,
      idempotencyKey: input.idempotencyKey,
    }).first();
    const order = { ...input, merchantId };
    if (
      existing &&
      (existing.reference !== input.reference ||
        minor(existing.amount) !== minor(input.amount) ||
        existing.currency !== input.currency ||
        !isDeepStrictEqual(existing.metadata, input.metadata))
    )
      throw new ConflictException(
        'Checkout idempotency key already used for another order',
      );
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    let session = existing;
    if (session && session.expiresAt.getTime() <= Date.now())
      session = await this.prisma.db.orm.public.CheckoutSession.where({
        id: session.id,
        merchantId,
      }).update({ status: 'active', expiresAt });
    if (!session) {
      try {
        session = await this.prisma.db.orm.public.CheckoutSession.create({
          ...order,
          createdById,
          status: 'active',
          expiresAt,
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        session = await this.prisma.db.orm.public.CheckoutSession.where({
          merchantId,
          idempotencyKey: input.idempotencyKey,
        }).first();
      }
    }
    if (!session)
      throw new ConflictException('Could not persist checkout session');
    if (
      session.reference !== input.reference ||
      minor(session.amount) !== minor(input.amount) ||
      session.currency !== input.currency ||
      !isDeepStrictEqual(session.metadata, input.metadata)
    )
      throw new ConflictException(
        'Checkout idempotency key already used for another order',
      );
    const checkoutToken = this.jwt.sign(
      { sessionId: session.id, order },
      { audience, expiresIn: '15m', algorithm: 'HS256' },
    );
    return { checkoutToken, expiresInSeconds: 900 };
  }

  async read(merchantId: string, token: string): Promise<Order> {
    try {
      const { order, sessionId } = this.jwt.verify<{
        order: Order;
        sessionId: string;
      }>(token, {
        audience,
        algorithms: ['HS256'],
      });
      if (order?.merchantId !== merchantId || !sessionId) throw new Error();
      const session = await this.prisma.db.orm.public.CheckoutSession.where({
        id: sessionId,
        merchantId,
      }).first();
      if (
        session &&
        ['active', 'completed'].includes(session.status) &&
        session.expiresAt.getTime() > Date.now() &&
        session.reference === order.reference &&
        session.idempotencyKey === order.idempotencyKey
      )
        return order;
    } catch {
      // Return the same error for malformed and expired tokens.
    }
    throw new UnauthorizedException('Invalid or expired checkout session');
  }
}
