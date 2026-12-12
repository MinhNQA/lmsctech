'use client';

import { ROLE_LABELS, RuntimeMode, UserRole } from '@lms/shared';
import {
  ChevronDown,
  ChevronUp,
  Database,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';

const ROLE_ORDER: readonly { role: UserRole; shortLabel: string }[] = [
  { role: UserRole.STUDENT, shortLabel: 'Sinh viên' },
  { role: UserRole.LECTURER, shortLabel: 'Giảng viên' },
  { role: UserRole.CONTENT_MANAGER, shortLabel: 'QLND' },
  { role: UserRole.ACADEMIC_STAFF, shortLabel: 'Giáo vụ' },
  { role: UserRole.ADMIN, shortLabel: 'Admin' },
];

export function DemoControlBar() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    systemState,
    apiOnline,
    isLoading,
    isMutating,
    currentUser,
    isAuthenticated,
    toggleDbMode,
    seedDemo,
    resetDemo,
    refreshState,
    quickLogin,
    logout,
  } = useDataProvider();

  const [open, setOpen] = useState(false);

  const dbEnabled = systemState?.dbEnabled ?? false;
  const isDbFull = systemState?.runtimeMode === RuntimeMode.DB_FULL && dbEnabled;

  const handleQuickRole = async (role: UserRole) => {
    const user = await quickLogin(role);
    if (user && (pathname === '/auth/login' || pathname === '/')) {
      setOpen(false);
      router.push('/dashboard');
    }
  };

  const handleLogout = async () => {
    await logout();
    if (pathname !== '/auth/login') {
      router.push('/auth/login');
    }
  };

  return (
    <div className="print:hidden">
      {open ? (
        <div
          role="dialog"
          aria-label="Demo Control"
          className="fixed bottom-16 right-4 z-50 w-[336px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/95 p-4 text-xs text-neutral-800 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-neutral-200/80 pb-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-neutral-900">
              <Wrench className="h-3.5 w-3.5 text-ptit-red-600" />
              <span>Demo Control</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng điều khiển demo"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>Đóng</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void toggleDbMode(!dbEnabled)}
              title={
                apiOnline
                  ? 'Chuyển đổi chế độ DB: ON / OFF'
                  : 'Cần kết nối API để chuyển đổi chế độ DB'
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                dbEnabled
                  ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-amber-500/30 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Database className="h-3 w-3" />
              <span>DB: {dbEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <span className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-1 font-medium text-neutral-700">
              {isDbFull ? 'DB+FE+BE' : 'LocalStorage+BE'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                apiOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  apiOnline ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span>{apiOnline ? 'API Online' : 'API Offline'}</span>
            </span>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void seedDemo()}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-neutral-900 px-3 py-1.5 font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Seed Demo</span>
            </button>
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void resetDemo()}
              className="inline-flex items-center justify-center gap-1 rounded-full border border-neutral-200 bg-white px-3 py-1.5 font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              disabled={isLoading || isMutating}
              onClick={() => void refreshState()}
              aria-label="Làm mới trạng thái hệ thống"
              title="Làm mới trạng thái hệ thống"
              className="inline-flex items-center justify-center rounded-full border border-neutral-200 bg-white p-1.5 text-neutral-600 transition hover:bg-neutral-50 hover:text-neutral-900 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          <div className="mt-3 border-t border-neutral-200/80 pt-3">
            <p className="mb-2 text-[11px] font-medium text-neutral-500">
              Đăng nhập nhanh theo vai trò
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_ORDER.map(({ role, shortLabel }) => {
                const active = isAuthenticated && currentUser?.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={isMutating || !apiOnline}
                    onClick={() => void handleQuickRole(role)}
                    title={`Đăng nhập nhanh tài khoản ${ROLE_LABELS[role]}`}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? 'bg-neutral-900 text-white'
                        : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {isAuthenticated && currentUser ? (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-200/80 pt-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <UserCheck className="h-3.5 w-3.5" />
                <span>{currentUser.username}</span>
              </span>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              >
                <LogOut className="h-3 w-3" />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-xl border border-black/10 bg-white/90 px-3 py-2 text-xs font-medium text-neutral-800 shadow-lg backdrop-blur-md transition hover:bg-white"
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            apiOnline ? 'bg-emerald-500' : 'bg-amber-500'
          }`}
        />
        <span>DB: {dbEnabled ? 'ON' : 'OFF'}</span>
        <span className="text-neutral-300">·</span>
        <span className="inline-flex items-center gap-1 text-neutral-700">
          <Wrench className="h-3 w-3" />
          <span>Demo</span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-neutral-500" />
        )}
      </button>
    </div>
  );
}
