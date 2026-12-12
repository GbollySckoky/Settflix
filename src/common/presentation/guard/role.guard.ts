import { CanActivate, ForbiddenException, Injectable } from "@nestjs/common";
import { AuthRole } from "../decorator/roles.decorator.js";
import { Reflector } from "@nestjs/core";


interface AuthenticatedRequest extends Request {
  user?: { id: string; email: string; role: AuthRole };
}

@Injectable()
export class RoleGuard implements CanActivate {
    constructor( private reflector: Reflector) {}

    canActivate(context: any): boolean {
        const requiredRoles = this.reflector.get<AuthRole[]>('roles', context.getHandler());
        

        if (!requiredRoles || requiredRoles.length === 0) {
            return true; // No roles required, allow access
        }

        const request: AuthenticatedRequest = context.switchToHttp().getRequest();
        const user = request.user;

        if (!user) {
            throw new ForbiddenException(
                `Access denied. User not authenticated. Required roles: ${requiredRoles.join(', ')}`,
            );
        }

        return requiredRoles.includes(user.role);
    }
}
