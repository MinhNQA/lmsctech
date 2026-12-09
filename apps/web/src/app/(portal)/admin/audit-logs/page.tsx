'use client';

import {
  AuditAction,
  AuditLogEntity,
  ROLE_LABELS,
  UserRole,
} from '@lms/shared';
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

const PAGE_LIMIT = 15;

const AUDIT_ACTION_META: Record<
  AuditAction,
  { label: string; tone: 'info' | 'warning' | 'danger' | 'success' | 'neutral' | 'ptit' }
> = {
  [AuditAction.USER_CREATED]: { label: 'Tạo tài khoản', tone: 'success' },
  [AuditAction.USER_UPDATED]: { label: 'Cập nhật tài khoản', tone: 'info' },
  [AuditAction.USER_STATUS_CHANGED]: { label: 'Đổi trạng thái tài khoản', tone: 'warning' },
  [AuditAction.USER_ROLE_CHANGED]: { label: 'Đổi vai trò RBAC', tone: 'warning' },
  [AuditAction.PASSWORD_RESET]: { label: 'Đặt lại mật khẩu', tone: 'danger' },
  [AuditAction.QUIZ_KEY_UPDATED]: { label: 'Sửa đáp án Quiz (BR-12)', tone: 'ptit' },
  [AuditAction.GRADE_EDITED]: { label: 'Chỉnh sửa điểm (BR-23)', tone: 'ptit' },
  [AuditAction.CLASS_CLOSED]: { label: 'Đóng lớp học phần (BR-25)', tone: 'danger' },
};

const TARGET_TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'user', label: 'Người dùng (user)' },
  { value: 'quiz', label: 'Bài kiểm tra (quiz)' },
  { value: 'submission', label: 'Bài nộp & Điểm (submission)' },
  { value: 'class', label: 'Lớp học phần (class)' },
];

export default function AdminAuditLogsPage() {
  const { provider, currentUser } = useDataProvider();

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<AuditAction | ''>('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AuditLogEntity[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState<AuditLogEntity | null>(null);

  const isAdmin = currentUser?.role === UserRole.ADMIN;

  const fetchLogs = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await provider.auditLogs.list({
        search: search.trim() || undefined,
        action: actionFilter || undefined,
        targetType: targetTypeFilter || undefined,
        from: fromDate ? new Date(`${fromDate}T00:00:00`).toISOString() : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59.999`).toISOString() : undefined,
        page,
        limit: PAGE_LIMIT,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải nhật ký kiểm toán.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    actionFilter,
    fromDate,
    isAdmin,
    page,
    provider.auditLogs,
    search,
    targetTypeFilter,
    toDate,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLogs();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchLogs]);

  const handleResetFilters = () => {
    setSearch('');
    setActionFilter('');
    setTargetTypeFilter('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  if (currentUser && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          403 — Chỉ dành cho Quản trị viên (Admin)
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ tài khoản có vai trò <strong>Admin</strong> mới được phép tra cứu Nhật ký kiểm toán hệ thống (SCR-19).
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-ptit-red-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay về Bảng điều khiển</span>
          </Link>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="space-y-5">
      {/* Header & NFR-SEC-07 Immutable Read-Only Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
              SCR-19 · Nhật ký Kiểm toán Hệ thống (Audit Log)
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Lịch sử Thao tác Nhạy cảm ({total} bản ghi)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại bộ lọc</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchLogs()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* NFR-SEC-07 Read-only Banner */}
        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-xs text-slate-800"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ptit-red-700" />
          <div>
            <p className="font-bold text-slate-900">
              Chế độ Chỉ đọc Tuyệt đối — Nhật ký Bất biến (NFR-SEC-07 / BR-30)
            </p>
            <p className="mt-0.5 text-slate-600">
              Nhật ký kiểm toán được ghi nhận tự động theo nguyên tắc chỉ thêm mới (append-only). Hệ
              thống nghiêm cấm và không cung cấp bất kỳ thao tác chỉnh sửa hoặc xóa bản ghi nào.
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm người thực hiện, ID đối tượng, lý do..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-ptit-red-600 focus:outline-none"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value as AuditAction | '');
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ptit-red-600 focus:outline-none"
          >
            <option value="">Tất cả hành động</option>
            {(Object.keys(AUDIT_ACTION_META) as AuditAction[]).map((action) => (
              <option key={action} value={action}>
                {AUDIT_ACTION_META[action].label}
              </option>
            ))}
          </select>

          <select
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ptit-red-600 focus:outline-none"
          >
            <option value="">Tất cả loại đối tượng</option>
            {TARGET_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label="Từ ngày"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs focus:border-ptit-red-600 focus:outline-none"
            />
            <input
              type="date"
              aria-label="Đến ngày"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs focus:border-ptit-red-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {items.length === 0 && !loading ? (
        <EmptyState
          title="Không có bản ghi nhật ký phù hợp"
          description="Thử thay đổi bộ lọc thời gian, loại hành động hoặc từ khóa tìm kiếm."
          icon={<Activity className="h-6 w-6" />}
        />
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-4 py-3">Lý do</th>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {items.map((log) => {
                  const meta = AUDIT_ACTION_META[log.action] ?? {
                    label: log.action,
                    tone: 'neutral' as const,
                  };
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setInspecting(log)}
                      className="cursor-pointer transition hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{log.actorUsername}</p>
                        <p className="text-[11px] text-slate-500">
                          {ROLE_LABELS[log.actorRole] ?? log.actorRole}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={meta.tone} label={meta.label} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {log.targetType}
                        </span>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                          {log.targetId}
                        </p>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-700">
                        {log.reason || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-500">
                        {log.ip || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspecting(log);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Soi chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row">
            <span>
              Trang <strong>{page}</strong> / {totalPages} · Tổng{' '}
              <strong>{total}</strong> bản ghi
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <span>Sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Read-only Detail Modal */}
      {inspecting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết bản ghi Audit Log"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    tone={AUDIT_ACTION_META[inspecting.action]?.tone ?? 'neutral'}
                    label={AUDIT_ACTION_META[inspecting.action]?.label ?? inspecting.action}
                  />
                  <span className="font-mono text-xs text-slate-500">{inspecting.id}</span>
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  Chi tiết Bản ghi Kiểm toán (Chỉ đọc)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspecting(null)}
                aria-label="Đóng chi tiết"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">Người thực hiện (Actor)</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {inspecting.actorUsername} ({ROLE_LABELS[inspecting.actorRole] ?? inspecting.actorRole})
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    ID: {inspecting.actorId}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-slate-500">Thời gian &amp; Địa chỉ IP</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {new Date(inspecting.createdAt).toLocaleString('vi-VN')}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    IP: {inspecting.ip || 'Không ghi nhận'}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Đối tượng tác động (Target)</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900">
                  {inspecting.targetType} · {inspecting.targetId}
                </p>
              </div>

              {inspecting.reason ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="font-semibold text-amber-900">Lý do giải trình</p>
                  <p className="mt-0.5 text-amber-950">{inspecting.reason}</p>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold text-slate-700">Giá trị cũ (oldValue)</p>
                  <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                    {inspecting.oldValue
                      ? JSON.stringify(inspecting.oldValue, null, 2)
                      : 'null'}
                  </pre>
                </div>
                <div>
                  <p className="mb-1 font-semibold text-slate-700">Giá trị mới (newValue)</p>
                  <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                    {inspecting.newValue
                      ? JSON.stringify(inspecting.newValue, null, 2)
                      : 'null'}
                  </pre>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 px-6 py-3">
              <button
                type="button"
                onClick={() => setInspecting(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
