import { AuditAction, UserRole } from '@lms/shared';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let persistence: PersistenceRouterService;
  let auditService: AuditService;

  beforeEach(() => {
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
  });

  it('records immutable audit logs with optional metadata and ip', async () => {
    const created = await auditService.record({
      actorId: 'usr-admin-01',
      actorUsername: 'admin',
      actorRole: UserRole.ADMIN,
      action: AuditAction.USER_CREATED,
      targetType: 'user',
      targetId: 'usr-sv-01',
      oldValue: null,
      newValue: { username: 'sv01', role: UserRole.STUDENT },
      reason: 'Tạo tài khoản mới',
      ip: '127.0.0.1',
    });

    expect(created.id).toMatch(/^aud-/);
    expect(created.actorId).toBe('usr-admin-01');
    expect(created.action).toBe(AuditAction.USER_CREATED);
    expect(created.ip).toBe('127.0.0.1');
    expect(created.createdAt).toBeTruthy();

    const stored = await persistence.auditLogs.findById(created.id);
    expect(stored).not.toBeNull();
    expect(stored?.reason).toBe('Tạo tài khoản mới');
  });

  it('queries logs sorted newest-first with date range, actor, action, targetType, and case-insensitive search', async () => {
    await persistence.auditLogs.replaceAll([
      {
        id: 'aud-1',
        actorId: 'usr-admin-01',
        actorUsername: 'AdminRoot',
        actorRole: UserRole.ADMIN,
        action: AuditAction.USER_CREATED,
        targetType: 'user',
        targetId: 'usr-sv-01',
        reason: 'Init student',
        createdAt: '2026-10-01T08:00:00.000Z',
      },
      {
        id: 'aud-2',
        actorId: 'usr-gv-01',
        actorUsername: 'gv.minh',
        actorRole: UserRole.LECTURER,
        action: AuditAction.GRADE_EDITED,
        targetType: 'submission',
        targetId: 'sub-999',
        reason: 'Phúc khảo bài tập Lab 1',
        createdAt: '2026-10-05T10:30:00.000Z',
      },
      {
        id: 'aud-3',
        actorId: 'usr-staff-01',
        actorUsername: 'giaovu.lan',
        actorRole: UserRole.ACADEMIC_STAFF,
        action: AuditAction.CLASS_CLOSED,
        targetType: 'class',
        targetId: 'cls-web-01',
        reason: 'Kết thúc học kỳ',
        createdAt: '2026-10-10T16:00:00.000Z',
      },
    ]);

    const allDesc = await auditService.queryLogs({});
    expect(allDesc.total).toBe(3);
    expect(allDesc.page).toBe(1);
    expect(allDesc.limit).toBe(20);
    expect(allDesc.items.map((l) => l.id)).toEqual(['aud-3', 'aud-2', 'aud-1']);

    const byDateRange = await auditService.queryLogs({
      from: '2026-10-05T00:00:00.000Z',
      to: '2026-10-09',
    });
    expect(byDateRange.total).toBe(1);
    expect(byDateRange.items[0].id).toBe('aud-2');

    const byDateOnlyInclusive = await auditService.queryLogs({
      from: '2026-10-10',
      to: '2026-10-10',
    });
    expect(byDateOnlyInclusive.total).toBe(1);
    expect(byDateOnlyInclusive.items[0].id).toBe('aud-3');

    const byActorAndAction = await auditService.queryLogs({
      actorId: 'usr-gv-01',
      action: AuditAction.GRADE_EDITED,
      targetType: 'SUBMISSION',
    });
    expect(byActorAndAction.total).toBe(1);
    expect(byActorAndAction.items[0].id).toBe('aud-2');

    const bySearchUsername = await auditService.queryLogs({
      search: 'adminroot',
    });
    expect(bySearchUsername.items.map((i) => i.id)).toEqual(['aud-1']);

    const bySearchTarget = await auditService.queryLogs({ search: 'CLS-WEB' });
    expect(bySearchTarget.items.map((i) => i.id)).toEqual(['aud-3']);

    const bySearchReason = await auditService.queryLogs({
      search: 'PHÚC KHẢO',
    });
    expect(bySearchReason.items.map((i) => i.id)).toEqual(['aud-2']);
  });

  it('paginates results and caps limit at 100', async () => {
    const entries = Array.from({ length: 105 }, (_, i) => ({
      id: `aud-${String(i + 1).padStart(3, '0')}`,
      actorId: 'usr-admin-01',
      actorUsername: 'admin',
      actorRole: UserRole.ADMIN,
      action: AuditAction.USER_UPDATED,
      targetType: 'user',
      targetId: `usr-${i}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
    }));
    await persistence.auditLogs.replaceAll(entries);

    const capped = await auditService.queryLogs({ page: 1, limit: 250 });
    expect(capped.limit).toBe(100);
    expect(capped.total).toBe(105);
    expect(capped.items).toHaveLength(100);
    expect(capped.items[0].id).toBe('aud-105');

    const page2 = await auditService.queryLogs({ page: 2, limit: 100 });
    expect(page2.items).toHaveLength(5);
    expect(page2.items[0].id).toBe('aud-005');
    expect(page2.items[4].id).toBe('aud-001');
  });

  it('exposes only read-only GET handler on AuditController (NFR-SEC-07)', () => {
    const prototypeKeys = Object.getOwnPropertyNames(
      AuditController.prototype,
    ).filter((k) => k !== 'constructor');
    expect(prototypeKeys).toEqual(['list']);
  });
});
