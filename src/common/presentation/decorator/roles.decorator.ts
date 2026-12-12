import { SetMetadata } from "@nestjs/common";

export const ROLES_KEY = 'roles';

export type AuthRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'FINANCE' | 'VIEWER';

export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);