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

  const [collapsed, setCollapsed] = useState(false);
  const [loginPopoverOpen, setLoginPopoverOpen] = useState(false);

  const isLoginRoute = pathname === '/auth/login';
  const dbEnabled = systemState?.dbEnabled ?? false;
  const isDbFull = systemState?.runtimeMode === RuntimeMode.DB_FULL && dbEnabled;

  const handleQuickRole = async (role: UserRole) => {
    const user = await quickLogin(role);
    if (user && (pathname === '/auth/login' || pathname === '/')) {
      setLoginPopoverOpen(false);
      router.push('/dashboard');
    }
  };

  const handleLogout = async () => {
    await logout();
    if (pathname !== '/auth/login') {
      router.push('/auth/login');
    }
  };

  if (isLoginRoute) {
    return (
      <>
        {loginPopoverOpen ? (
          <div className="fixed bottom-16 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/95 p-4 text-xs text-neutral-800 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200/80 pb-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-neutral-900">
                <Wrench className="h-3.5 w-3.5 text-ptit-red-600" />
                <span>Demo Control</span>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopoverOpen(false)}
                className="rounded-full px-2 py-0.5 text-[11px] font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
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
          onClick={() => setLoginPopoverOpen((prev) => !prev)}
          aria-expanded={loginPopoverOpen}
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/85 px-3.5 py-2 text-xs font-medium text-neutral-800 shadow-lg backdrop-blur-md transition hover:bg-white"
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
            <span>Demo Control</span>
          </span>
          {loginPopoverOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-neutral-500" />
          )}
        </button>
      </>
    );
  }

  if (collapsed) {
    return (
      <div className="border-b border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-3.5 w-3.5 text-ptit-red-400" />
            <span className="font-semibold text-white">Demo Control</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                dbEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              DB: {dbEnabled ? 'ON' : 'OFF'}
            </span>
            <span className="hidden text-slate-400 sm:inline">
              {isAuthenticated && currentUser
                ? `${currentUser.fullName} (${ROLE_LABELS[currentUser.role]})`
                : 'Chưa đăng nhập'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <span>Mở rộng</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Wrench className="h-3.5 w-3.5 text-ptit-red-400" />
            <span>LMS CTech Demo</span>
          </span>

          {/* DB ON/OFF badge + toggle */}
          <button
            type="button"
            disabled={isMutating || !apiOnline}
            onClick={() => void toggleDbMode(!dbEnabled)}
            title={
              apiOnline
                ? 'Chuyển đổi chế độ DB: ON / OFF'
                : 'Cần kết nối API để chuyển đổi chế độ DB'
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
              dbEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>DB: {dbEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Runtime mode pill */}
          <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800 px-2 py-1 font-medium text-slate-200">
            Mode: {isDbFull ? 'DB+FE+BE' : 'LocalStorage+BE'}
          </span>

          {/* API Online/Offline dot */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium ${
              apiOnline
                ? 'border-emerald-500/30 bg-emerald-950/60 text-emerald-300'
                : 'border-red-500/30 bg-red-950/60 text-red-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                apiOnline ? 'bg-emerald-400' : 'bg-red-400'
              }`}
            />
            <span>API: {apiOnline ? 'Online' : 'Offline'}</span>
          </span>

          {/* Seed / Reset / Refresh */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void seedDemo()}
              className="inline-flex items-center gap-1 rounded-md bg-ptit-red-700 px-2.5 py-1 font-medium text-white transition hover:bg-ptit-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Seed Demo</span>
            </button>
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void resetDemo()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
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
              className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800 p-1 text-slate-300 transition hover:bg-slate-700 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>

        {/* Live 5-Role Quick-Login Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400">
            Đăng nhập nhanh:
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {ROLE_ORDER.map(({ role, shortLabel }) => {
              const active = isAuthenticated && currentUser?.role === role;
              return (
                <button
                  key={role}
                  type="button"
                  disabled={isMutating || !apiOnline}
                  onClick={() => void handleQuickRole(role)}
                  title={`Đăng nhập nhanh tài khoản ${ROLE_LABELS[role]}`}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'bg-ptit-red-700 text-white shadow-sm ring-1 ring-ptit-red-400'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          {isAuthenticated && currentUser ? (
            <div className="flex items-center gap-1.5 border-l border-slate-700 pl-2">
              <span className="hidden items-center gap-1 text-[11px] text-emerald-300 md:inline-flex">
                <UserCheck className="h-3 w-3" />
                <span>{currentUser.username}</span>
              </span>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200 transition hover:border-red-500/40 hover:bg-red-950/60 hover:text-red-200 disabled:opacity-50"
              >
                <LogOut className="h-3 w-3" />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Thu gọn thanh điều khiển demo"
            className="ml-1 inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
