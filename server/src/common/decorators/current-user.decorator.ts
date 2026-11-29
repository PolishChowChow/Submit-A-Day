import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

/** What AuthGuard attaches to the request after verifying the token. */
export type AuthUser = { id: string };

export type AuthenticatedRequest = Request & { user?: AuthUser };

/** The signed-in user of a guarded route: `@CurrentUser() user: AuthUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const user = ctx.switchToHttp().getRequest<AuthenticatedRequest>().user;
    // Only reachable if a route is marked @Public() but still asks for the user.
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
