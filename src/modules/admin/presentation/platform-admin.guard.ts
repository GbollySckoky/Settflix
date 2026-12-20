import {
  Injectable,
  type ExecutionContext,
  type CanActivate,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiExtension } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import {
  AdminRepository,
  type PlatformRole,
} from '../domain/admin.repository.js';

const allowedRoles = Reflector.createDecorator<PlatformRole[]>();
export function PlatformRoles(...roles: PlatformRole[]) {
  return applyDecorators(
    allowedRoles(roles),
    ApiExtension('x-platform-roles', roles),
  );
}
@Injectable()
/**
 * PlatformAdminGuard
 * This is the name of your custom guard. 
 * Its responsibility is to determine whether a user can access a Settlix admin endpoint.
 * 
 * implements
 * This is a TypeScript keyword that ensures a class follows a particular contract.
 * It tells TypeScript that PlatformAdminGuard must implement the methods defined by CanActivate.
 * 
 * CanActivate
 * This is an interface provided by NestJS.
 * 
 * What is ExecutionContext?
 * It gives your guard access to information about the current request and the controller method being called.
 * 
 * How everything works together
 * Incoming request
       ↓
AuthGuard('jwt')
Is the user authenticated?
       ↓
PlatformAdminGuard
Is the user authorized?
       ↓
Controller
       ↓
Service
       ↓
Repository
       ↓
Database
 */
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly repo: AdminRepository,
  ) {}
  // What is ExecutionContext?
  // It gives your guard access to information about the current request and the controller method being called.
  async canActivate(ctx: ExecutionContext) {
    const roles = this.reflector.get(allowedRoles, ctx.getHandler());
    const { adminId: id, version } = ctx
      .switchToHttp()
      .getRequest<{ user: { adminId: string; version: number } }>().user;
    if (!roles?.length || !isUUID(id)) return false;
    const staff = await this.repo.activeStaff(id);
    if (!staff || version !== staff.version) return false;
    const role = staff.role;
    if (!role || !roles.includes(role)) return false;
    ctx.switchToHttp().getRequest().user = {
      adminId: id,
      email: staff.email,
      role,
    };
    return true;
  }
}
