import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  type AuthTokensDto,
  type UserEntity,
  UserRole,
} from '@lms/shared';
import { randomUUID } from 'crypto';
import * as jwt from 'jsonwebtoken';

export interface JwtTokenPayload {
  sub: string;
  username: string;
  role: UserRole;
  type: 'access' | 'refresh';
  jti: string;
  iat?: number;
  exp?: number;
}

const ACCESS_EXPIRES_IN = '30m';
const REFRESH_EXPIRES_IN = '7d';
const ACCESS_EXPIRES_IN_SEC = 30 * 60;
const REFRESH_EXPIRES_IN_SEC = 7 * 24 * 60 * 60;

@Injectable()
export class TokenService {
  private readonly revokedJtis = new Set<string>();

  private getAccessSecret(): string {
    return (
      process.env.JWT_SECRET || 'lms-ctech-dev-jwt-secret-change-in-prod'
    );
  }

  private getRefreshSecret(): string {
    return (
      process.env.JWT_REFRESH_SECRET ||
      'lms-ctech-dev-refresh-secret-change-in-prod'
    );
  }

  signTokenPair(
    user: Pick<UserEntity, 'id' | 'username' | 'role'>,
  ): AuthTokensDto {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();

    const accessPayload: JwtTokenPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      type: 'access',
      jti: accessJti,
    };

    const refreshPayload: JwtTokenPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      type: 'refresh',
      jti: refreshJti,
    };

    const accessToken = jwt.sign(accessPayload, this.getAccessSecret(), {
      expiresIn: ACCESS_EXPIRES_IN,
    });

    const refreshToken = jwt.sign(refreshPayload, this.getRefreshSecret(), {
      expiresIn: REFRESH_EXPIRES_IN,
    });

    return {
      accessToken,
      refreshToken,
      expiresInSec: ACCESS_EXPIRES_IN_SEC,
      refreshExpiresInSec: REFRESH_EXPIRES_IN_SEC,
    };
  }

  verifyAccessToken(token: string): JwtTokenPayload {
    return this.verifyToken(token, this.getAccessSecret(), 'access');
  }

  verifyRefreshToken(token: string): JwtTokenPayload {
    return this.verifyToken(token, this.getRefreshSecret(), 'refresh');
  }

  revoke(jti: string): void {
    if (jti) {
      this.revokedJtis.add(jti);
    }
  }

  isRevoked(jti: string): boolean {
    return this.revokedJtis.has(jti);
  }

  private verifyToken(
    token: string,
    secret: string,
    expectedType: 'access' | 'refresh',
  ): JwtTokenPayload {
    let decoded: jwt.JwtPayload | string;
    try {
      decoded = jwt.verify(token, secret);
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
    }

    if (
      !decoded ||
      typeof decoded === 'string' ||
      decoded.type !== expectedType ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.jti !== 'string'
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Token không hợp lệ.',
      });
    }

    if (this.isRevoked(decoded.jti)) {
      throw new UnauthorizedException({
        code: 'TOKEN_REVOKED',
        message: 'Phiên đăng nhập đã được thu hồi.',
      });
    }

    return decoded as unknown as JwtTokenPayload;
  }
}
