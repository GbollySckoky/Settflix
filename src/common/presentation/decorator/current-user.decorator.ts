import { ExecutionContext } from "@nestjs/common";
import { AuthUser } from "../../../modules/auth/presentation/interface/auth.interface.js";

/**
 * 12:59Claude responded: What it does: extracts the logged-in user from the request so your controllers can access it cleanly.What it does: extracts the logged-in user from the request so your controllers can access it cleanly.
 * data — anything you pass into the decorator e.g. @CurrentUser('email'). We don't use it here
 * ctx — the execution context, gives you access to the underlying HTTP request/response
 * AuthUser['user'] — tells TypeScript this function returns { id: number; email: string }
 * 
 * Request hits controller
       ↓
    JwtAuthGuard verifies token
        ↓
    JwtStrategy.validate() runs → returns { id, email }
        ↓
    Passport attaches it to request.user
        ↓
    @CurrentUser() decorator extracts request.user
        ↓
    Your controller receives it as `user`
 */

export const CurrentUser = () => {
    (data: unknown, context: ExecutionContext): AuthUser => {
        const request = context
            .switchToHttp()
            .getRequest<Request & { user: AuthUser }>();
        return request.user;
    }
}