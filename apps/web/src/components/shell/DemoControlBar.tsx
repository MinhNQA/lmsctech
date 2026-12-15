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
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';

const ROLE_ORDER: readonly { role: UserRole; shortLabel: string }[] = [
  { role: UserRole.STUDENT, shortLabel: 'Sinh viên' },
  { role: UserRole.LECTURER, shortLabel: 'Giảng viên' },
  { role: UserRole.CONTENT_MANAGER, shortLabel: 'Quản lý nội dung' },
  { role: UserRole.ACADEMIC_STAFF, shortLabel: 'Giáo vụ' },
  { role: UserRole.ADMIN, shortLabel: 'Quản trị viên' },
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

  const [popoverOpen, setPopoverOpen] = useState(false);

  const dbEnabled = systemState?.dbEnabled ?? false;
  const isDbFull = systemState?.runtimeMode === RuntimeMode.DB_FULL && dbEnabled;

  const handleQuickRole = async (role: UserRole) => {
    const user = await quickLogin(role);
    if (user) {
      setPopoverOpen(false);
      if (pathname === '/auth/login' || pathname === '/') {
        router.push('/dashboard');
      } else {
        router.push('/dashboard');
      }
    }
  };

  const handleLogout = async () => {
    await logout();
    setPopoverOpen(false);
    if (pathname !== '/auth/login') {
      router.push('/auth/login');
    }
  };

  return (
    <div className="print:hidden">
      {popoverOpen ? (
        <div className="fixed bottom-16 right-4 z-40 w-[356px] max-w-[calc(100vw-2rem)] rounded-2xl border border-brand-200 bg-white/95 p-4 text-xs text-slate-800 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2 border-b border-brand-100 pb-2.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                <Wrench className="h-3.5 w-3.5" />
              </span>
              <span>Điều khiển mẫu</span>
            </div>
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              className="rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-brand-50 hover:text-brand-800"
            >
              Đóng
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void toggleDbMode(!dbEnabled)}
              title={
                apiOnline
                  ? 'Chuyển đổi chế độ lưu trữ Cơ sở dữ liệu'
                  : 'Cần kết nối máy chủ để chuyển đổi chế độ lưu trữ'
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                dbEnabled
                  ? 'border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100'
                  : 'border-sun-300 bg-sun-100 text-sun-800 hover:bg-sun-200'
              }`}
            >
              <Database className="h-3 w-3" />
              <span>CSDL: {dbEnabled ? 'Bật' : 'Tắt'}</span>
            </button>

            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700">
              {isDbFull ? 'Máy chủ + CSDL' : 'Bộ nhớ cục bộ'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                apiOnline
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  apiOnline ? 'bg-brand-600' : 'bg-rose-500'
                }`}
              />
              <span>{apiOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
            </span>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void seedDemo()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Nạp dữ liệu mẫu</span>
            </button>
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void resetDemo()}
              className="inline-flex items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-sun-50 hover:border-sun-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại</span>
            </button>
            <button
              type="button"
              disabled={isLoading || isMutating}
              onClick={() => void refreshState()}
              aria-label="Làm mới trạng thái hệ thống"
              title="Làm mới trạng thái hệ thống"
              className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          <div className="mt-3 border-t border-brand-100 pt-3">
            <p className="mb-2 text-[11px] font-medium text-slate-500">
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
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'border border-brand-200 bg-brand-50/70 text-brand-800 hover:bg-brand-100'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {isAuthenticated && currentUser ? (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-brand-100 pt-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-700">
                <UserCheck className="h-3.5 w-3.5" />
                <span>{currentUser.fullName}</span>
              </span>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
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
        onClick={() => setPopoverOpen((prev) => !prev)}
        aria-expanded={popoverOpen}
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/95 px-3.5 py-2 text-xs font-medium text-slate-800 shadow-lg backdrop-blur-md transition hover:border-brand-300 hover:bg-brand-50/90"
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${
            apiOnline ? 'bg-brand-600' : 'bg-sun-500'
          }`}
        />
        <span className="font-semibold text-brand-800">
          CSDL: {dbEnabled ? 'Bật' : 'Tắt'}
        </span>
        <span className="text-slate-300">·</span>
        <span className="inline-flex items-center gap-1 text-slate-700">
          <Wrench className="h-3 w-3 text-brand-600" />
          <span>Điều khiển mẫu</span>
        </span>
        {popoverOpen ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
        )}
      </button>
    </div>
  );
}
