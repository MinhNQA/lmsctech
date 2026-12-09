import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { type PublicUser, UserStatus } from '@lms/shared';
import type { Request } from 'express';
import { PersistenceRouterService } from '../../../database/persistence-router.service';
import { toPublicUser } from '../auth.service';
import { TokenService } from '../token.service';

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
  tokenJti?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly persistence: PersistenceRouterService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Vui lòng đăng nhập để tiếp tục.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Thiếu access token xác thực.',
      });
    }

    const payload = this.tokenService.verifyAccessToken(token);
    const user = await this.persistence.users.findById(payload.sub);

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Tài khoản không tồn tại hoặc phiên đăng nhập đã hết hạn.',
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Tài khoản đang bị vô hiệu hóa.',
      });
    }

    request.user = toPublicUser(user);
    request.tokenJti = payload.jti;
    return true;
  }
}
