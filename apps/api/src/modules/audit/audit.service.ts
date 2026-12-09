import { Injectable } from '@nestjs/common';
import {
  AuditAction,
  type AuditLogEntity,
  type AuditLogsListResponseDto,
  type AuditLogsQueryDto,
  UserRole,
} from '@lms/shared';
import { randomUUID } from 'crypto';
import { PersistenceRouterService } from '../../database/persistence-router.service';

export interface RecordAuditInput {
  actorId: string;
  actorUsername: string;
  actorRole: UserRole;
  action: AuditAction;
  targetType: string;
  targetId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  ip?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly persistence: PersistenceRouterService) {}

  /** Records an immutable audit entry for security-sensitive mutations. */
  async record(input: RecordAuditInput): Promise<AuditLogEntity> {
    const entry: AuditLogEntity = {
      id: `aud-${randomUUID()}`,
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      oldValue: input.oldValue ?? null,
      newValue: input.newValue ?? null,
      reason: input.reason ?? null,
      ...(input.ip ? { ip: input.ip } : {}),
      createdAt: new Date().toISOString(),
    };

    return this.persistence.auditLogs.create(entry);
  }

  /** Queries immutable audit logs with filtering, newest-first sorting, and pagination (UC17, NFR-SEC-07). */
  async queryLogs(query: AuditLogsQueryDto): Promise<AuditLogsListResponseDto> {
    const allLogs = await this.persistence.auditLogs.findAll();

    const fromMs = query.from ? Date.parse(query.from.trim()) : NaN;
    const toMs = query.to ? this.parseEndBoundMs(query.to.trim()) : NaN;
    const actorId = query.actorId?.trim();
    const targetType = query.targetType?.trim().toLowerCase();
    const search = query.search?.trim().toLowerCase();

    const indexed = allLogs
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        const createdMs = Date.parse(item.createdAt);
        if (Number.isFinite(fromMs) && createdMs < fromMs) {
          return false;
        }
        if (Number.isFinite(toMs) && createdMs > toMs) {
          return false;
        }
        if (actorId && item.actorId !== actorId) {
          return false;
        }
        if (query.action && item.action !== query.action) {
          return false;
        }
        if (targetType && item.targetType.toLowerCase() !== targetType) {
          return false;
        }
        if (search) {
          const matchesSearch =
            item.actorUsername.toLowerCase().includes(search) ||
            item.targetId.toLowerCase().includes(search) ||
            (item.reason ?? '').toLowerCase().includes(search);
          if (!matchesSearch) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const timeDiff =
          Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt);
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return b.idx - a.idx;
      });

    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit) || 20)));
    const total = indexed.length;
    const start = (page - 1) * limit;
    const items = indexed.slice(start, start + limit).map((entry) => entry.item);

    return {
      items,
      total,
      page,
      limit,
    };
  }

  private parseEndBoundMs(rawTo: string): number {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawTo)) {
      return Date.parse(`${rawTo}T23:59:59.999Z`);
    }
    return Date.parse(rawTo);
  }
}
