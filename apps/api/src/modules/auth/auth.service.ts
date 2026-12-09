import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AttemptStatus,
  type AuthSessionResponse,
  type ChangePasswordRequestDto,
  LOGIN_LOCKOUT_MINUTES,
  LOGIN_LOCKOUT_THRESHOLD,
  type LoginRequestDto,
  type PublicUser,
  type UpdateProfileRequestDto,
  type UserEntity,
  UserStatus,
} from '@lms/shared';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import {
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
} from './password.util';
import { TokenService } from './token.service';

export function toPublicUser(user: UserEntity): PublicUser {
  const { passwordHash: _ignored, ...publicUser } = user;
  return publicUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly tokenService: TokenService,
  ) {}

  toPublicUser(user: UserEntity): PublicUser {
    return toPublicUser(user);
  }

  private async hasActiveQuizAttempt(studentId: string): Promise<boolean> {
    const activeAttempt = await this.persistence.quizAttempts.findOne(
      (attempt) =>
        attempt.studentId === studentId &&
        attempt.status === AttemptStatus.DANG_LAM,
    );
    return Boolean(activeAttempt);
  }

  async login(dto: LoginRequestDto): Promise<AuthSessionResponse> {
    const identifier = dto.username.trim().toLowerCase();
    const user = await this.persistence.users.findOne(
      (candidate) =>
        candidate.username.toLowerCase() === identifier ||
        (candidate.studentCode
          ? candidate.studentCode.toLowerCase() === identifier
          : false),
    );

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Tài khoản đang bị vô hiệu hóa.',
      });
    }

    const nowMs = Date.now();
    const lockedUntilMs = user.lockedUntil
      ? new Date(user.lockedUntil).getTime()
      : null;

    if (lockedUntilMs !== null && lockedUntilMs > nowMs) {
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: `Tài khoản tạm thời bị khóa đến ${user.lockedUntil}. Vui lòng thử lại sau.`,
        },
        HttpStatus.LOCKED,
      );
    }

    const passwordValid = await verifyPassword(dto.password, user.passwordHash);
    if (!passwordValid) {
      // Reset count if a prior temporary lock already expired.
      const baseFailCount =
        lockedUntilMs !== null && lockedUntilMs <= nowMs
          ? 0
          : (user.failedLoginCount ?? 0);
      const nextFailCount = baseFailCount + 1;
      const nowIso = new Date(nowMs).toISOString();

      if (nextFailCount >= LOGIN_LOCKOUT_THRESHOLD) {
        const lockedUntil = new Date(
          nowMs + LOGIN_LOCKOUT_MINUTES * 60 * 1000,
        ).toISOString();

        await this.persistence.users.updateById(user.id, {
          failedLoginCount: nextFailCount,
          lockedUntil,
          updatedAt: nowIso,
        });

        throw new HttpException(
          {
            code: 'ACCOUNT_LOCKED',
            message: `Tài khoản đã bị khóa ${LOGIN_LOCKOUT_MINUTES} phút do đăng nhập sai ${LOGIN_LOCKOUT_THRESHOLD} lần liên tiếp.`,
          },
          HttpStatus.LOCKED,
        );
      }

      await this.persistence.users.updateById(user.id, {
        failedLoginCount: nextFailCount,
        lockedUntil: null,
        updatedAt: nowIso,
      });

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    let authenticatedUser = user;
    if ((user.failedLoginCount ?? 0) > 0 || user.lockedUntil) {
      const updated = await this.persistence.users.updateById(user.id, {
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: new Date(nowMs).toISOString(),
      });
      if (updated) {
        authenticatedUser = updated;
      }
    }

    const [tokens, activeQuizProtected] = await Promise.all([
      Promise.resolve(this.tokenService.signTokenPair(authenticatedUser)),
      this.hasActiveQuizAttempt(authenticatedUser.id),
    ]);

    return {
      user: toPublicUser(authenticatedUser),
      tokens,
      activeQuizProtected,
    };
  }

  logout(jti?: string): { loggedOut: true } {
    if (jti) {
      this.tokenService.revoke(jti);
    }
    return { loggedOut: true };
  }

  async refresh(refreshToken: string): Promise<AuthSessionResponse> {
    const payload = this.tokenService.verifyRefreshToken(refreshToken);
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

    const activeQuizProtected = await this.hasActiveQuizAttempt(user.id);
    this.tokenService.revoke(payload.jti);
    const tokens = this.tokenService.signTokenPair(user);

    return {
      user: toPublicUser(user),
      tokens,
      activeQuizProtected,
    };
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.persistence.users.findById(userId);
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy thông tin người dùng.',
      });
    }
    return toPublicUser(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileRequestDto,
  ): Promise<PublicUser> {
    const existing = await this.persistence.users.findById(userId);
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy thông tin người dùng.',
      });
    }

    const patch: Partial<UserEntity> = {
      updatedAt: new Date().toISOString(),
    };

    if (dto.fullName !== undefined) {
      const trimmed = dto.fullName.trim();
      if (!trimmed) {
        throw new BadRequestException({
          code: 'INVALID_FULL_NAME',
          message: 'Họ tên không được để trống.',
        });
      }
      patch.fullName = trimmed;
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (normalizedEmail !== existing.email.toLowerCase()) {
        const conflict = await this.persistence.users.findOne(
          (candidate) =>
            candidate.id !== userId &&
            candidate.email.toLowerCase() === normalizedEmail,
        );
        if (conflict) {
          throw new ConflictException({
            code: 'CONFLICT',
            message: 'Email đã được sử dụng.',
          });
        }
      }
      patch.email = normalizedEmail;
    }

    if (dto.phone !== undefined) {
      patch.phone = dto.phone.trim();
    }

    if (dto.address !== undefined) {
      patch.address = dto.address.trim();
    }

    const updated = await this.persistence.users.updateById(userId, patch);
    if (!updated) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy thông tin người dùng.',
      });
    }

    return toPublicUser(updated);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordRequestDto,
  ): Promise<{ changed: true }> {
    const user = await this.persistence.users.findById(userId);
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy thông tin người dùng.',
      });
    }

    const currentValid = await verifyPassword(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!currentValid) {
      throw new BadRequestException({
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Mật khẩu hiện tại không chính xác.',
      });
    }

    if (
      dto.confirmPassword !== undefined &&
      dto.newPassword !== dto.confirmPassword
    ) {
      throw new BadRequestException({
        code: 'PASSWORD_CONFIRM_MISMATCH',
        message: 'Xác nhận mật khẩu mới không khớp.',
      });
    }

    assertPasswordPolicy(dto.newPassword);

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException({
        code: 'SAME_PASSWORD',
        message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.',
      });
    }

    const passwordHash = await hashPassword(dto.newPassword);
    await this.persistence.users.updateById(userId, {
      passwordHash,
      updatedAt: new Date().toISOString(),
    });

    return { changed: true };
  }
}
