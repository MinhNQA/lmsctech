'use client';

import {
  PublicUser,
  ROLE_LABELS,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Unlock,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BulkImportModal,
  ResetPasswordModal,
  UserFormModal,
} from '@/components/admin/UserModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

const PAGE_LIMIT = 10;

const ROLE_OPTIONS: readonly UserRole[] = [
  UserRole.STUDENT,
  UserRole.LECTURER,
  UserRole.CONTENT_MANAGER,
  UserRole.ACADEMIC_STAFF,
  UserRole.ADMIN,
];

export default function AdminUsersPage() {
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState<PublicUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal states
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [resetTarget, setResetTarget] = useState<PublicUser | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const isAdmin = currentUser?.role === UserRole.ADMIN;

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await provider.users.list({
        search: search.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: PAGE_LIMIT,
      });
      setUsers(response.items);
      setTotal(response.total);
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách người dùng.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, page, provider.users, roleFilter, search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchUsers();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchUsers]);

  const handleUnlockUser = async (user: PublicUser) => {
    try {
      await provider.users.update(user.id, { unlock: true });
      syncLocalCounts();
      toast.success(`Đã mở khóa tài khoản ${user.username}.`);
      void fetchUsers();
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể mở khóa tài khoản.';
      toast.error(msg);
    }
  };

  if (currentUser && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          403 — Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ tài khoản có vai trò <strong>Admin</strong> mới được phép truy cập
          màn hình Quản lý người dùng (SCR-03).
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ptit-red-800"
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
      {/* Header & Primary Actions */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
              SCR-03 · Quản trị người dùng &amp; RBAC
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Danh sách tài khoản hệ thống ({total})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-ptit-red-700" />
              <span>Import CSV (UC03)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingUser(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-ptit-red-800"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo tài khoản</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên đăng nhập, họ tên, email, mã SV..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-ptit-red-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as UserRole | '');
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">Tất cả vai trò</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 sm:col-span-3">
            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as UserStatus | '');
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">Tất cả trạng thái</option>
              <option value={UserStatus.ACTIVE}>Hoạt động (ACTIVE)</option>
              <option value={UserStatus.INACTIVE}>Vô hiệu hóa (INACTIVE)</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchUsers()}
              aria-label="Làm mới danh sách"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Users Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {!loading && users.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Không tìm thấy tài khoản phù hợp"
              description="Thử thay đổi bộ lọc tìm kiếm hoặc tạo tài khoản mới."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Họ tên &amp; Email</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái &amp; Khóa</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const isLocked = Boolean(
                    u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now(),
                  );

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-xs font-semibold text-slate-900">
                            {u.username}
                          </code>
                          {isSelf ? (
                            <span className="rounded bg-ptit-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-ptit-red-800">
                              Bạn
                            </span>
                          ) : null}
                        </div>
                        {u.studentCode ? (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Mã SV: <span className="font-mono">{u.studentCode}</span>
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>

                      <td className="px-4 py-3">
                        <StatusBadge tone="ptit" label={ROLE_LABELS[u.role]} />
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            tone={u.status === UserStatus.ACTIVE ? 'success' : 'danger'}
                            withDot
                            label={
                              u.status === UserStatus.ACTIVE
                                ? 'Hoạt động'
                                : 'Vô hiệu hóa'
                            }
                          />
                          {isLocked ? (
                            <span
                              title={`Khóa đến ${new Date(u.lockedUntil!).toLocaleString('vi-VN')}`}
                              className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700"
                            >
                              <Lock className="h-3 w-3" />
                              <span>Khóa tạm</span>
                            </span>
                          ) : null}
                        </div>
                        {isLocked && u.lockedUntil ? (
                          <p className="mt-1 text-[11px] text-red-600">
                            Đến {new Date(u.lockedUntil).toLocaleTimeString('vi-VN')}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTarget(u)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Đặt lại MK</span>
                          </button>
                          {isLocked ? (
                            <button
                              type="button"
                              onClick={() => void handleUnlockUser(u)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Mở khóa</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span>
            Trang <strong>{page}</strong> / <strong>{totalPages}</strong> · Tổng{' '}
            <strong>{total}</strong> tài khoản
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <span>Sau</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Modals */}
      <UserFormModal
        open={formOpen}
        editingUser={editingUser}
        onClose={() => setFormOpen(false)}
        onSuccess={() => void fetchUsers()}
      />

      <ResetPasswordModal
        user={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={() => void fetchUsers()}
      />

      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSuccess={() => void fetchUsers()}
      />
    </div>
  );
}
