import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PublicUser } from '@lms/shared';

export const CurrentUser = createParamDecorator(
  (data: keyof PublicUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: PublicUser }>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
