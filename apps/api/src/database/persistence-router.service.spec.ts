import {
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AttemptStatus,
  RuntimeMode,
  UserRole,
  UserStatus,
} from '@lms/shared';
import type { Connection } from 'mongoose';
import { DatabaseConnectionService } from './database-connection.service';
import { PersistenceRouterService } from './persistence-router.service';

describe('PersistenceRouterService', () => {
  let connectionService: jest.Mocked<DatabaseConnectionService>;
  let router: PersistenceRouterService;

  beforeEach(() => {
    connectionService = {
      onModuleInit: jest.fn(),
      onModuleDestroy: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn().mockResolvedValue(undefined),
      isConnected: jest.fn().mockReturnValue(false),
      getConnection: jest.fn().mockReturnValue(null),
      getCurrentUri: jest.fn().mockReturnValue('mongodb://127.0.0.1:27017/lms_ctech'),
    } as unknown as jest.Mocked<DatabaseConnectionService>;

    router = new PersistenceRouterService(connectionService);
    router.onModuleInit();
  });

  it('defaults to DB: OFF (LOCALSTORAGE_HYBRID) when not connected', async () => {
    expect(router.isDbEnabled()).toBe(false);
    expect(router.getRuntimeMode()).toBe(RuntimeMode.LOCALSTORAGE_HYBRID);

    const state = await router.getSystemState(true);
    expect(state.dbEnabled).toBe(false);
    expect(state.dbConnected).toBe(false);
    expect(state.seeded).toBe(false);
    expect(state.counts.users).toBe(0);
  });

  it('increments stateVersion across writes, imports, and resets', async () => {
    const v0 = router.getStateVersion();
    const now = new Date().toISOString();

    await router.users.create({
      id: 'u1',
      username: 'sv01',
      email: 'sv01@ctech.edu.vn',
      passwordHash: 'hash',
      fullName: 'Sinh Vien 01',
      role: UserRole.STUDENT,
      studentCode: 'CT001',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(router.getStateVersion()).toBe(v0 + 1);

    await router.users.updateById('u1', { fullName: 'Sinh Vien Updated' });
    expect(router.getStateVersion()).toBe(v0 + 2);

    const snapshot = await router.exportSnapshot();
    expect(snapshot.collections.users).toHaveLength(1);
    expect(snapshot.collections.users[0].fullName).toBe('Sinh Vien Updated');

    await router.resetAllData();
    expect(await router.users.count()).toBe(0);
    expect(router.getStateVersion()).toBe(v0 + 3);

    await router.importSnapshot(snapshot);
    expect(await router.users.count()).toBe(1);
    expect(router.getStateVersion()).toBeGreaterThan(v0 + 3);
  });

  it('enforces unique and sparse constraints on users in MemoryRepository', async () => {
    const now = new Date().toISOString();

    await router.users.create({
      id: 'u1',
      username: 'Lecturer1',
      email: 'lec1@ctech.edu.vn',
      passwordHash: 'hash',
      fullName: 'Lecturer 1',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Another user without studentCode should succeed (sparse unique)
    await router.users.create({
      id: 'u2',
      username: 'Lecturer2',
      email: 'lec2@ctech.edu.vn',
      passwordHash: 'hash',
      fullName: 'Lecturer 2',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Case-insensitive duplicate username throws ConflictException
    await expect(
      router.users.create({
        id: 'u3',
        username: 'lecturer1',
        email: 'lec3@ctech.edu.vn',
        passwordHash: 'hash',
        fullName: 'Lecturer 3',
        role: UserRole.LECTURER,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        createdAt: now,
        updatedAt: now,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces partial unique constraint on active quiz attempts (status === DangLam)', async () => {
    const now = new Date().toISOString();

    await router.quizAttempts.create({
      id: 'att-1',
      quizId: 'q1',
      classId: 'c1',
      studentId: 's1',
      attemptNo: 1,
      status: AttemptStatus.DANG_LAM,
      startedAt: now,
      serverEndsAt: now,
      answers: [],
      updatedAt: now,
    });

    // Second DangLam attempt for same student+quiz fails
    await expect(
      router.quizAttempts.create({
        id: 'att-2',
        quizId: 'q1',
        classId: 'c1',
        studentId: 's1',
        attemptNo: 2,
        status: AttemptStatus.DANG_LAM,
        startedAt: now,
        serverEndsAt: now,
        answers: [],
        updatedAt: now,
      }),
    ).rejects.toThrow(ConflictException);

    // Submit first attempt -> then a new DangLam attempt is allowed
    await router.quizAttempts.updateById('att-1', {
      status: AttemptStatus.DA_NOP,
      submittedAt: now,
    });

    const att2 = await router.quizAttempts.create({
      id: 'att-2',
      quizId: 'q1',
      classId: 'c1',
      studentId: 's1',
      attemptNo: 2,
      status: AttemptStatus.DANG_LAM,
      startedAt: now,
      serverEndsAt: now,
      answers: [],
      updatedAt: now,
    });
    expect(att2.attemptNo).toBe(2);
  });

  it('keeps DB: OFF and throws ServiceUnavailableException when MongoDB connection fails', async () => {
    connectionService.connect.mockRejectedValueOnce(
      new Error('connect ECONNREFUSED'),
    );

    await expect(router.setDbEnabled(true)).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(router.isDbEnabled()).toBe(false);
    expect(router.getRuntimeMode()).toBe(RuntimeMode.LOCALSTORAGE_HYBRID);
  });

  it('switches to DB_FULL when connection succeeds and back to LOCALSTORAGE_HYBRID when disabled', async () => {
    const fakeConnection = {
      models: {},
      model: jest.fn().mockReturnValue({}),
    } as unknown as Connection;

    connectionService.connect.mockResolvedValueOnce(fakeConnection);
    connectionService.isConnected.mockReturnValue(true);
    connectionService.getConnection.mockReturnValue(fakeConnection);

    await router.setDbEnabled(true, 'mongodb://127.0.0.1:27017/lms_test');
    expect(router.isDbEnabled()).toBe(true);
    expect(router.getRuntimeMode()).toBe(RuntimeMode.DB_FULL);

    connectionService.isConnected.mockReturnValue(false);
    connectionService.getConnection.mockReturnValue(null);
    await router.setDbEnabled(false);

    expect(router.isDbEnabled()).toBe(false);
    expect(router.getRuntimeMode()).toBe(RuntimeMode.LOCALSTORAGE_HYBRID);
    expect(connectionService.disconnect).toHaveBeenCalledTimes(1);
  });
});
