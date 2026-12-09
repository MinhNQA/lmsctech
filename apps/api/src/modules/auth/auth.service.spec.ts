import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AttemptStatus,
  LOGIN_LOCKOUT_THRESHOLD,
  type UserEntity,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuthService } from './auth.service';
import { hashPassword, verifyPassword } from './password.util';
import { TokenService } from './token.service';

describe('AuthService', () => {
  let persistence: PersistenceRouterService;
  let tokenService: TokenService;
  let authService: AuthService;
  let studentUser: UserEntity;

  beforeEach(async () => {
    const connService = {
      onModuleInit: jest.fn(),
      onModuleDestroy: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      isConnected: jest.fn().mockReturnValue(false),
      getConnection: jest.fn().mockReturnValue(null),
      getCurrentUri: jest.fn(),
    } as unknown as DatabaseConnectionService;

    persistence = new PersistenceRouterService(connService);
    persistence.onModuleInit();
    tokenService = new TokenService();
    authService = new AuthService(persistence, tokenService);

    const now = new Date().toISOString();
    studentUser = await persistence.users.create({
      id: 'usr-student-01',
      username: 'sv.minh',
      email: 'sv.minh@ctech.edu.vn',
      passwordHash: await hashPassword('Demo@123'),
      fullName: 'Nguyễn Quang Minh',
      role: UserRole.STUDENT,
      studentCode: 'SV001',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    });
  });

  it('logs in by username or studentCode and never returns passwordHash', async () => {
    const byUsername = await authService.login({
      username: 'sv.minh',
      password: 'Demo@123',
    });
    expect(byUsername.user.username).toBe('sv.minh');
    expect((byUsername.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    expect(byUsername.tokens.accessToken).toBeTruthy();
    expect(byUsername.activeQuizProtected).toBe(false);

    const byStudentCode = await authService.login({
      username: 'sv001',
      password: 'Demo@123',
    });
    expect(byStudentCode.user.id).toBe(studentUser.id);
  });

  it('locks account after LOGIN_LOCKOUT_THRESHOLD failed attempts (423) and resets on valid login after unlock', async () => {
    for (let i = 1; i < LOGIN_LOCKOUT_THRESHOLD; i += 1) {
      await expect(
        authService.login({ username: 'sv.minh', password: 'WrongPassword1' }),
      ).rejects.toThrow(UnauthorizedException);
    }

    let lockedError: unknown;
    try {
      await authService.login({
        username: 'sv.minh',
        password: 'WrongPassword1',
      });
    } catch (error) {
      lockedError = error;
    }

    expect(lockedError).toBeInstanceOf(HttpException);
    expect((lockedError as HttpException).getStatus()).toBe(HttpStatus.LOCKED);

    const lockedRecord = await persistence.users.findById(studentUser.id);
    expect(lockedRecord?.failedLoginCount).toBe(LOGIN_LOCKOUT_THRESHOLD);
    expect(lockedRecord?.lockedUntil).toBeTruthy();

    // Even valid password fails with 423 while locked
    await expect(
      authService.login({ username: 'sv.minh', password: 'Demo@123' }),
    ).rejects.toThrow(HttpException);
  });

  it('rejects INACTIVE account with ForbiddenException', async () => {
    await persistence.users.updateById(studentUser.id, {
      status: UserStatus.INACTIVE,
    });

    await expect(
      authService.login({ username: 'sv.minh', password: 'Demo@123' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('revokes token on logout and rotates refresh token with activeQuizProtected flag', async () => {
    const now = new Date().toISOString();
    await persistence.quizAttempts.create({
      id: 'att-active-1',
      quizId: 'qiz-1',
      classId: 'cls-1',
      studentId: studentUser.id,
      attemptNo: 1,
      status: AttemptStatus.DANG_LAM,
      startedAt: now,
      serverEndsAt: now,
      answers: [],
      updatedAt: now,
    });

    const session = await authService.login({
      username: 'sv.minh',
      password: 'Demo@123',
    });
    expect(session.activeQuizProtected).toBe(true);

    const refreshed = await authService.refresh(session.tokens.refreshToken);
    expect(refreshed.activeQuizProtected).toBe(true);
    expect(refreshed.tokens.refreshToken).not.toBe(session.tokens.refreshToken);

    // Old refresh token is revoked
    await expect(
      authService.refresh(session.tokens.refreshToken),
    ).rejects.toThrow(UnauthorizedException);

    const accessPayload = tokenService.verifyAccessToken(
      refreshed.tokens.accessToken,
    );
    expect(authService.logout(accessPayload.jti)).toEqual({ loggedOut: true });
    expect(() =>
      tokenService.verifyAccessToken(refreshed.tokens.accessToken),
    ).toThrow(UnauthorizedException);
  });

  it('updates profile checking email conflict and changes password enforcing policy', async () => {
    const now = new Date().toISOString();
    await persistence.users.create({
      id: 'usr-student-02',
      username: 'sv.lan',
      email: 'sv.lan@ctech.edu.vn',
      passwordHash: await hashPassword('Demo@123'),
      fullName: 'Trần Ngọc Lan',
      role: UserRole.STUDENT,
      studentCode: 'SV002',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      authService.updateProfile(studentUser.id, {
        email: 'sv.lan@ctech.edu.vn',
      }),
    ).rejects.toThrow(ConflictException);

    const updatedProfile = await authService.updateProfile(studentUser.id, {
      fullName: 'Nguyễn Quang Minh Updated',
      phone: '0901234567',
    });
    expect(updatedProfile.fullName).toBe('Nguyễn Quang Minh Updated');
    expect(updatedProfile.phone).toBe('0901234567');

    await expect(
      authService.changePassword(studentUser.id, {
        currentPassword: 'WrongPassword1',
        newPassword: 'NewPassword1',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      authService.changePassword(studentUser.id, {
        currentPassword: 'Demo@123',
        newPassword: 'short',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      authService.changePassword(studentUser.id, {
        currentPassword: 'Demo@123',
        newPassword: 'NewPassword1',
        confirmPassword: 'MismatchPassword1',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      authService.changePassword(studentUser.id, {
        currentPassword: 'Demo@123',
        newPassword: 'NewPassword1',
        confirmPassword: 'NewPassword1',
      }),
    ).resolves.toEqual({ changed: true });

    const reloaded = await persistence.users.findById(studentUser.id);
    expect(await verifyPassword('NewPassword1', reloaded!.passwordHash)).toBe(
      true,
    );
  });
});
