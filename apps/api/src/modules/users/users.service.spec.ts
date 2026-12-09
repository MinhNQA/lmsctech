import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  AuditAction,
  type PublicUser,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.service';
import { hashPassword, verifyPassword } from '../auth/password.util';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let persistence: PersistenceRouterService;
  let auditService: AuditService;
  let usersService: UsersService;
  let adminActor: PublicUser;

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
    auditService = new AuditService(persistence);
    usersService = new UsersService(persistence, auditService);

    const now = new Date().toISOString();
    const adminEntity = await persistence.users.create({
      id: 'usr-admin-01',
      username: 'admin',
      email: 'admin@ctech.edu.vn',
      passwordHash: await hashPassword('Demo@123'),
      fullName: 'Quản trị hệ thống',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    });
    adminActor = toPublicUser(adminEntity);
  });

  it('creates user, enforces password policy and unique constraints, and records sanitized audit log', async () => {
    const created = await usersService.create(
      {
        username: 'sv.new',
        email: 'sv.new@ctech.edu.vn',
        fullName: 'Sinh viên Mới',
        password: 'Password123',
        role: UserRole.STUDENT,
        studentCode: 'SV999',
      },
      adminActor,
      '127.0.0.1',
    );

    expect(created.username).toBe('sv.new');
    expect((created as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    await expect(
      usersService.create(
        {
          username: 'SV.NEW',
          email: 'other@ctech.edu.vn',
          fullName: 'Duplicate',
          password: 'Password123',
          role: UserRole.STUDENT,
        },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);

    const logs = await persistence.auditLogs.findAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe(AuditAction.USER_CREATED);
    expect(logs[0].newValue?.passwordHash).toBeUndefined();
  });

  it('enforces BR-29 self-deactivation and last active admin protection', async () => {
    await expect(
      usersService.update(
        adminActor.id,
        { status: UserStatus.INACTIVE },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      usersService.update(
        adminActor.id,
        { role: UserRole.LECTURER },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Adding a second active admin allows demoting the first
    await usersService.create(
      {
        username: 'admin2',
        email: 'admin2@ctech.edu.vn',
        fullName: 'Admin Hai',
        password: 'Password123',
        role: UserRole.ADMIN,
      },
      adminActor,
    );

    const demoted = await usersService.update(
      adminActor.id,
      { role: UserRole.ACADEMIC_STAFF },
      adminActor,
    );
    expect(demoted.role).toBe(UserRole.ACADEMIC_STAFF);
  });

  it('supports unlock, password reset, and filtered pagination list', async () => {
    const created = await usersService.create(
      {
        username: 'gv.test',
        email: 'gv.test@ctech.edu.vn',
        fullName: 'Giảng viên Test',
        password: 'Password123',
        role: UserRole.LECTURER,
      },
      adminActor,
    );

    await persistence.users.updateById(created.id, {
      failedLoginCount: 5,
      lockedUntil: new Date(Date.now() + 60000).toISOString(),
    });

    const unlocked = await usersService.update(
      created.id,
      { unlock: true },
      adminActor,
    );
    expect(unlocked.failedLoginCount).toBe(0);
    expect(unlocked.lockedUntil).toBeNull();

    await usersService.resetPassword(
      created.id,
      { newPassword: 'ResetPass123' },
      adminActor,
    );
    const reloaded = await persistence.users.findById(created.id);
    expect(await verifyPassword('ResetPass123', reloaded!.passwordHash)).toBe(
      true,
    );

    const listResult = await usersService.list({
      search: 'Giảng viên',
      role: UserRole.LECTURER,
      page: 1,
      limit: 10,
    });
    expect(listResult.total).toBe(1);
    expect(listResult.items[0].username).toBe('gv.test');
  });

  it('validates bulk import dryRun, rejects all inserts when any error exists, and commits clean batch', async () => {
    const dryWithError = await usersService.bulkImport(
      {
        dryRun: false,
        rows: [
          {
            username: 'sv.batch1',
            email: 'batch1@ctech.edu.vn',
            fullName: 'Batch One',
            role: UserRole.STUDENT,
            studentCode: 'SV101',
          },
          {
            username: 'sv.batch1',
            email: 'invalid-email',
            fullName: '',
            role: 'UNKNOWN_ROLE',
          },
        ],
      },
      adminActor,
    );

    expect(dryWithError.errorCount).toBe(1);
    expect(dryWithError.createdCount).toBe(0);
    expect(await persistence.users.count()).toBe(1); // Only admin

    const dryOnly = await usersService.bulkImport(
      {
        dryRun: true,
        rows: [
          {
            username: 'sv.batch1',
            email: 'batch1@ctech.edu.vn',
            fullName: 'Batch One',
            role: UserRole.STUDENT,
            studentCode: 'SV101',
          },
        ],
      },
      adminActor,
    );
    expect(dryOnly.dryRun).toBe(true);
    expect(dryOnly.errorCount).toBe(0);
    expect(dryOnly.createdCount).toBe(0);

    const committed = await usersService.bulkImport(
      {
        dryRun: false,
        rows: [
          {
            username: 'sv.batch1',
            email: 'batch1@ctech.edu.vn',
            fullName: 'Batch One',
            role: UserRole.STUDENT,
            studentCode: 'SV101',
          },
          {
            username: 'sv.batch2',
            email: 'batch2@ctech.edu.vn',
            fullName: 'Batch Two',
            role: UserRole.STUDENT,
            studentCode: 'SV102',
          },
        ],
      },
      adminActor,
    );

    expect(committed.errorCount).toBe(0);
    expect(committed.createdCount).toBe(2);
    expect(await persistence.users.count()).toBe(3);
  });
});
