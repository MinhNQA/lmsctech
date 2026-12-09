import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  type BulkImportRowResult,
  type BulkImportUsersRequestDto,
  type BulkImportUsersResultDto,
  type CreateUserRequestDto,
  DEMO_DEFAULT_PASSWORD,
  PASSWORD_MIN_LENGTH,
  type PublicUser,
  type ResetUserPasswordRequestDto,
  type UpdateUserRequestDto,
  type UserEntity,
  UserRole,
  UserStatus,
  type UsersListQueryDto,
  type UsersListResponseDto,
} from '@lms/shared';
import { randomUUID } from 'crypto';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.service';
import {
  assertPasswordPolicy,
  hashPassword,
  isPasswordPolicyValid,
} from '../auth/password.util';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = new Set<string>(Object.values(UserRole));

@Injectable()
export class UsersService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly auditService: AuditService,
  ) {}

  async list(query: UsersListQueryDto): Promise<UsersListResponseDto> {
    const allUsers = await this.persistence.users.findAll();
    const search = query.search?.trim().toLowerCase();

    const filtered = allUsers.filter((user) => {
      if (query.role && user.role !== query.role) {
        return false;
      }
      if (query.status && user.status !== query.status) {
        return false;
      }
      if (search) {
        const haystack = [
          user.username,
          user.fullName,
          user.email,
          user.studentCode ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) {
          return false;
        }
      }
      return true;
    });

    filtered.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.username.localeCompare(b.username);
    });

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.max(1, Math.min(100, query.limit ?? 20));
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit).map(toPublicUser);

    return {
      items,
      total: filtered.length,
      page,
      limit,
    };
  }

  private async assertUniqueFields(
    fields: {
      username?: string;
      email?: string;
      studentCode?: string;
    },
    ignoreUserId?: string,
  ): Promise<void> {
    const allUsers = await this.persistence.users.findAll();

    for (const existing of allUsers) {
      if (ignoreUserId && existing.id === ignoreUserId) {
        continue;
      }
      if (
        fields.username &&
        existing.username.toLowerCase() === fields.username.toLowerCase()
      ) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Tên đăng nhập đã tồn tại.',
        });
      }
      if (
        fields.email &&
        existing.email.toLowerCase() === fields.email.toLowerCase()
      ) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Email đã được sử dụng.',
        });
      }
      if (
        fields.studentCode &&
        existing.studentCode &&
        existing.studentCode.toLowerCase() === fields.studentCode.toLowerCase()
      ) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Mã sinh viên đã tồn tại.',
        });
      }
    }
  }

  async create(
    dto: CreateUserRequestDto,
    actor: PublicUser,
    ip?: string,
  ): Promise<PublicUser> {
    assertPasswordPolicy(dto.password);

    const username = dto.username.trim();
    const email = dto.email.trim().toLowerCase();
    const fullName = dto.fullName.trim();
    const studentCode = dto.studentCode?.trim() || undefined;

    await this.assertUniqueFields({ username, email, studentCode });

    const now = new Date().toISOString();
    const passwordHash = await hashPassword(dto.password);

    const entity: UserEntity = {
      id: `usr-${randomUUID()}`,
      username,
      email,
      passwordHash,
      fullName,
      ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
      ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
      role: dto.role,
      ...(studentCode ? { studentCode } : {}),
      status: dto.status ?? UserStatus.ACTIVE,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.persistence.users.create(entity);
    const publicCreated = toPublicUser(created);

    await this.auditService.record({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: AuditAction.USER_CREATED,
      targetType: 'user',
      targetId: created.id,
      newValue: publicCreated as unknown as Record<string, unknown>,
      ip,
    });

    return publicCreated;
  }

  async update(
    id: string,
    dto: UpdateUserRequestDto,
    actor: PublicUser,
    ip?: string,
  ): Promise<PublicUser> {
    const existing = await this.persistence.users.findById(id);
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy tài khoản người dùng.',
      });
    }

    if (id === actor.id && dto.status === UserStatus.INACTIVE) {
      throw new BadRequestException({
        code: 'CANNOT_DEACTIVATE_SELF',
        message: 'Không thể tự vô hiệu hóa tài khoản Admin đang đăng nhập.',
      });
    }

    const demotingAdmin =
      dto.role !== undefined && dto.role !== UserRole.ADMIN;
    const deactivatingAdmin = dto.status === UserStatus.INACTIVE;

    if (
      existing.role === UserRole.ADMIN &&
      existing.status === UserStatus.ACTIVE &&
      (demotingAdmin || deactivatingAdmin)
    ) {
      const activeAdmins = await this.persistence.users.findMany(
        (u) => u.role === UserRole.ADMIN && u.status === UserStatus.ACTIVE,
      );
      if (activeAdmins.length <= 1) {
        throw new BadRequestException({
          code: 'LAST_ACTIVE_ADMIN_PROTECTED',
          message: 'Hệ thống phải luôn có ít nhất 1 Admin đang hoạt động.',
        });
      }
    }

    const email =
      dto.email !== undefined ? dto.email.trim().toLowerCase() : undefined;
    const studentCode =
      dto.studentCode !== undefined
        ? dto.studentCode.trim() || undefined
        : undefined;

    await this.assertUniqueFields({ email, studentCode }, id);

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
    if (email !== undefined) {
      patch.email = email;
    }
    if (dto.phone !== undefined) {
      patch.phone = dto.phone.trim();
    }
    if (dto.address !== undefined) {
      patch.address = dto.address.trim();
    }
    if (dto.role !== undefined) {
      patch.role = dto.role;
    }
    if (dto.studentCode !== undefined) {
      patch.studentCode = studentCode;
    }
    if (dto.status !== undefined) {
      patch.status = dto.status;
    }
    if (dto.unlock === true) {
      patch.failedLoginCount = 0;
      patch.lockedUntil = null;
    }

    const updated = await this.persistence.users.updateById(id, patch);
    if (!updated) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy tài khoản người dùng.',
      });
    }

    const publicOld = toPublicUser(existing);
    const publicNew = toPublicUser(updated);

    let action = AuditAction.USER_UPDATED;
    if (dto.role !== undefined && dto.role !== existing.role) {
      action = AuditAction.USER_ROLE_CHANGED;
    } else if (dto.status !== undefined && dto.status !== existing.status) {
      action = AuditAction.USER_STATUS_CHANGED;
    }

    await this.auditService.record({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action,
      targetType: 'user',
      targetId: id,
      oldValue: publicOld as unknown as Record<string, unknown>,
      newValue: publicNew as unknown as Record<string, unknown>,
      ip,
    });

    return publicNew;
  }

  async resetPassword(
    id: string,
    dto: ResetUserPasswordRequestDto,
    actor: PublicUser,
    ip?: string,
  ): Promise<{ reset: true }> {
    const existing = await this.persistence.users.findById(id);
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy tài khoản người dùng.',
      });
    }

    assertPasswordPolicy(dto.newPassword);
    const passwordHash = await hashPassword(dto.newPassword);

    await this.persistence.users.updateById(id, {
      passwordHash,
      failedLoginCount: 0,
      lockedUntil: null,
      updatedAt: new Date().toISOString(),
    });

    await this.auditService.record({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: AuditAction.PASSWORD_RESET,
      targetType: 'user',
      targetId: id,
      oldValue: {
        failedLoginCount: existing.failedLoginCount,
        lockedUntil: existing.lockedUntil ?? null,
      },
      newValue: {
        passwordReset: true,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      ip,
    });

    return { reset: true };
  }

  async bulkImport(
    dto: BulkImportUsersRequestDto,
    actor: PublicUser,
    ip?: string,
  ): Promise<BulkImportUsersResultDto> {
    const existingUsers = await this.persistence.users.findAll();
    const existingUsernames = new Set(
      existingUsers.map((u) => u.username.toLowerCase()),
    );
    const existingEmails = new Set(
      existingUsers.map((u) => u.email.toLowerCase()),
    );
    const existingStudentCodes = new Set(
      existingUsers
        .map((u) => u.studentCode?.toLowerCase())
        .filter((code): code is string => Boolean(code)),
    );

    const seenUsernames = new Set<string>();
    const seenEmails = new Set<string>();
    const seenStudentCodes = new Set<string>();

    const results: BulkImportRowResult[] = [];
    const preparedRows: {
      username: string;
      email: string;
      fullName: string;
      role: UserRole;
      studentCode?: string;
      rawPassword: string;
      phone?: string;
    }[] = [];

    const inputRows = dto.rows ?? [];
    for (let idx = 0; idx < inputRows.length; idx += 1) {
      const rawRow = inputRows[idx];
      const rowNumber = rawRow.rowNumber ?? idx + 1;
      const username = (rawRow.username ?? '').trim();
      const email = (rawRow.email ?? '').trim().toLowerCase();
      const fullName = (rawRow.fullName ?? '').trim();
      const role = String(rawRow.role ?? '').trim();
      const studentCode = rawRow.studentCode?.trim() || undefined;
      const phone = rawRow.phone?.trim() || undefined;
      const rawPassword = rawRow.password?.trim() || DEMO_DEFAULT_PASSWORD;

      const errors: string[] = [];

      if (!username) {
        errors.push('Thiếu tên đăng nhập (username).');
      } else {
        const lowerUsername = username.toLowerCase();
        if (existingUsernames.has(lowerUsername)) {
          errors.push(`Tên đăng nhập "${username}" đã tồn tại trong hệ thống.`);
        } else if (seenUsernames.has(lowerUsername)) {
          errors.push(`Tên đăng nhập "${username}" bị trùng trong danh sách import.`);
        }
        seenUsernames.add(lowerUsername);
      }

      if (!fullName) {
        errors.push('Thiếu họ và tên (fullName).');
      }

      if (!email || !EMAIL_REGEX.test(email)) {
        errors.push('Email không hợp lệ.');
      } else {
        if (existingEmails.has(email)) {
          errors.push(`Email "${email}" đã tồn tại trong hệ thống.`);
        } else if (seenEmails.has(email)) {
          errors.push(`Email "${email}" bị trùng trong danh sách import.`);
        }
        seenEmails.add(email);
      }

      if (!VALID_ROLES.has(role)) {
        errors.push(`Vai trò "${role}" không hợp lệ.`);
      }

      if (studentCode) {
        const lowerCode = studentCode.toLowerCase();
        if (existingStudentCodes.has(lowerCode)) {
          errors.push(`Mã sinh viên "${studentCode}" đã tồn tại trong hệ thống.`);
        } else if (seenStudentCodes.has(lowerCode)) {
          errors.push(`Mã sinh viên "${studentCode}" bị trùng trong danh sách import.`);
        }
        seenStudentCodes.add(lowerCode);
      }

      if (
        rawRow.password !== undefined &&
        rawRow.password.trim().length > 0 &&
        !isPasswordPolicyValid(rawPassword)
      ) {
        errors.push(
          `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự, gồm chữ cái và chữ số.`,
        );
      }

      const valid = errors.length === 0;
      results.push({
        rowNumber,
        username,
        email,
        valid,
        errors,
      });

      if (valid) {
        preparedRows.push({
          username,
          email,
          fullName,
          role: role as UserRole,
          studentCode,
          rawPassword,
          phone,
        });
      }
    }

    const dryRun = dto.dryRun !== false;
    const errorCount = results.filter((row) => !row.valid).length;
    const validCount = results.length - errorCount;

    if (dryRun || errorCount > 0) {
      return {
        dryRun,
        totalRows: results.length,
        validCount,
        errorCount,
        createdCount: 0,
        rows: results,
      };
    }

    // Pre-hash once per unique password to keep bulk commits fast.
    const hashCache = new Map<string, string>();
    for (const row of preparedRows) {
      if (!hashCache.has(row.rawPassword)) {
        hashCache.set(row.rawPassword, await hashPassword(row.rawPassword));
      }
    }

    const now = new Date().toISOString();
    let createdCount = 0;

    for (const row of preparedRows) {
      const entity: UserEntity = {
        id: `usr-${randomUUID()}`,
        username: row.username,
        email: row.email,
        passwordHash: hashCache.get(row.rawPassword)!,
        fullName: row.fullName,
        ...(row.phone ? { phone: row.phone } : {}),
        role: row.role,
        ...(row.studentCode ? { studentCode: row.studentCode } : {}),
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: now,
        updatedAt: now,
      };

      const created = await this.persistence.users.create(entity);
      createdCount += 1;

      await this.auditService.record({
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        action: AuditAction.USER_CREATED,
        targetType: 'user',
        targetId: created.id,
        newValue: toPublicUser(created) as unknown as Record<string, unknown>,
        reason: 'BULK_IMPORT',
        ip,
      });
    }

    return {
      dryRun: false,
      totalRows: results.length,
      validCount,
      errorCount: 0,
      createdCount,
      rows: results,
    };
  }
}
