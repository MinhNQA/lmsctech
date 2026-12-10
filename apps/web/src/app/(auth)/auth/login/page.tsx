'use client';

import {
  DEMO_ACCOUNTS,
  DemoAccountInfo,
  LOGIN_LOCKOUT_MINUTES,
  LOGIN_LOCKOUT_THRESHOLD,
  ROLE_LABELS,
} from '@lms/shared';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { AntigravityField } from '@/components/auth/AntigravityField';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

interface LoginErrorBanner {
  statusCode?: number;
  code?: string;
  message: string;
  lockedUntil?: string;
}

function CTechMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-6 w-6 shrink-0"
    >
      <defs>
        <linearGradient id="ctech-arch" x1="2" y1="19" x2="22" y2="5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="38%" stopColor="#7C3AED" />
          <stop offset="72%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M4.5 18.5C6.8 11.2 9.4 5.5 12 5.5C14.6 5.5 17.2 11.2 19.5 18.5"
        stroke="url(#ctech-arch)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.75 15.25C9.45 13.7 10.95 13 12 13C13.05 13 14.55 13.7 16.25 15.25"
        stroke="url(#ctech-arch)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const {
    apiOnline,
    currentUser,
    isAuthenticated,
    isMutating,
    login,
    quickLogin,
  } = useDataProvider();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showDemoTray, setShowDemoTray] = useState(false);
  const [authError, setAuthError] = useState<LoginErrorBanner | null>(null);

  const handleQuickFill = (account: DemoAccountInfo) => {
    setUsername(account.username);
    setPassword(account.password);
    setAuthError(null);
    toast.info(
      `Đã điền tài khoản mẫu: ${account.username} (${ROLE_LABELS[account.role]})`,
    );
  };

  const handleQuickLogin = async (account: DemoAccountInfo) => {
    setAuthError(null);
    const user = await quickLogin(account.role);
    if (user) {
      router.push('/dashboard');
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setAuthError({
        message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.',
      });
      return;
    }

    setSubmitting(true);
    setAuthError(null);
    try {
      const user = await login(trimmedUsername, password);
      toast.success(
        `Xin chào ${user.fullName} (${ROLE_LABELS[user.role]}).`,
        'Đăng nhập thành công',
      );
      router.push('/dashboard');
    } catch (error) {
      if (error instanceof ClientApiError) {
        const detailsObj =
          error.details && typeof error.details === 'object'
            ? (error.details as Record<string, unknown>)
            : null;
        const lockedUntil =
          typeof detailsObj?.lockedUntil === 'string'
            ? detailsObj.lockedUntil
            : undefined;

        setAuthError({
          statusCode: error.statusCode,
          code: error.code,
          message:
            error.statusCode === 401
              ? 'Tên đăng nhập hoặc mật khẩu không chính xác.'
              : error.message,
          lockedUntil,
        });
      } else {
        setAuthError({
          message: 'Không thể đăng nhập. Vui lòng thử lại sau.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isLockedBanner =
    authError?.statusCode === 423 || authError?.code === 'ACCOUNT_LOCKED';
  const isInactiveBanner =
    authError?.statusCode === 403 || authError?.code === 'ACCOUNT_INACTIVE';

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-white text-[#0F1115]">
      <AntigravityField />

      {/* Minimal top header */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5 sm:px-8">
        <div className="flex items-center gap-2">
          <CTechMark />
          <span className="text-sm font-medium tracking-[-0.02em] text-[#0F1115]">
            LMS CTech
          </span>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white/80 px-3 py-1 text-xs font-medium text-[#5F6368] backdrop-blur-md">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              apiOnline ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span>{apiOnline ? 'API trực tuyến' : 'API ngoại tuyến'}</span>
        </div>
      </header>

      {/* Centered hero & glass sign-in card */}
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="flex items-center gap-2.5">
          <CTechMark />
          <span className="text-base font-medium tracking-[-0.02em] text-[#0F1115]">
            LMS CTech
          </span>
        </div>

        <h1 className="mt-4 max-w-xl text-center text-3xl font-medium leading-[1.12] tracking-[-0.035em] text-[#0F1115] sm:text-[42px]">
          Không gian học tập trực tuyến thế hệ mới
        </h1>
        <p className="mt-3 max-w-md text-center text-sm leading-relaxed text-[#5F6368] sm:text-[15px]">
          Đăng nhập bằng tài khoản học viện để tiếp tục học tập và giảng dạy.
        </p>

        <section
          aria-label="Biểu mẫu đăng nhập"
          className="mt-8 w-full max-w-[420px] rounded-[28px] border border-black/[0.08] bg-white/80 p-6 shadow-[0_24px_60px_-28px_rgba(15,17,21,0.14)] backdrop-blur-xl sm:p-8"
        >
          {isAuthenticated && currentUser ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950">
              <span>
                Đang đăng nhập: <strong>{currentUser.fullName}</strong> (
                {ROLE_LABELS[currentUser.role]})
              </span>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              >
                <span>Vào cổng thông tin</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}

          {authError ? (
            <div
              role="alert"
              className={`mb-5 flex items-start gap-3 rounded-2xl border p-3.5 text-sm ${
                isLockedBanner
                  ? 'border-red-200 bg-red-50/95 text-red-900'
                  : isInactiveBanner
                    ? 'border-orange-200 bg-orange-50/95 text-orange-900'
                    : 'border-amber-200 bg-amber-50/95 text-amber-950'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p className="text-xs font-semibold">
                  {isLockedBanner
                    ? 'Tài khoản bị khóa tạm thời'
                    : isInactiveBanner
                      ? 'Tài khoản đang bị vô hiệu hóa'
                      : 'Xác thực không thành công'}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed">
                  {authError.message}
                </p>
                {isLockedBanner && authError.lockedUntil ? (
                  <p className="mt-1 text-xs font-medium">
                    Mở khóa tự động lúc:{' '}
                    {new Date(authError.lockedUntil).toLocaleString('vi-VN')}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-medium text-[#0F1115]"
              >
                Tên đăng nhập hoặc email
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: sv.minh"
                className="mt-1.5 w-full rounded-2xl border border-black/[0.1] bg-white/95 px-4 py-3 text-sm text-[#0F1115] placeholder:text-neutral-400 transition focus:border-[#0F1115] focus:outline-none focus:ring-4 focus:ring-black/[0.05]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[#0F1115]"
                >
                  Mật khẩu
                </label>
                <span className="text-[11px] text-[#5F6368]">
                  Khóa {LOGIN_LOCKOUT_MINUTES} phút sau {LOGIN_LOCKOUT_THRESHOLD} lần sai
                </span>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full rounded-2xl border border-black/[0.1] bg-white/95 py-3 pl-4 pr-11 text-sm text-[#0F1115] placeholder:text-neutral-400 transition focus:border-[#0F1115] focus:outline-none focus:ring-4 focus:ring-black/[0.05]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2.5 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={submitting || isMutating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0F1115] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#232730] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xác thực...</span>
                  </>
                ) : (
                  <>
                    <span>Đăng nhập</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                aria-expanded={showDemoTray}
                onClick={() => setShowDemoTray((prev) => !prev)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F3F4F6] px-5 py-3 text-sm font-medium text-[#0F1115] transition hover:bg-[#E8EAED] sm:w-auto"
              >
                <span>Tài khoản mẫu</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#5F6368] transition-transform ${
                    showDemoTray ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </form>

          {showDemoTray ? (
            <div className="mt-5 border-t border-black/[0.06] pt-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#0F1115]">
                  5 vai trò dùng thử
                </span>
                <span className="text-[#5F6368]">
                  Mật khẩu:{' '}
                  <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-[#0F1115]">
                    Demo@123
                  </code>
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <div
                    key={account.role}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-white/90 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-[#0F1115]">
                          {ROLE_LABELS[account.role]}
                        </span>
                        <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-[#5F6368]">
                          {account.username}
                        </code>
                      </div>
                      <p className="truncate text-[11px] text-[#5F6368]">
                        {account.fullName}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={submitting || isMutating}
                        onClick={() => handleQuickFill(account)}
                        className="rounded-full border border-black/[0.08] bg-[#F3F4F6] px-3 py-1 text-[11px] font-medium text-[#0F1115] transition hover:bg-[#E8EAED] disabled:opacity-50"
                      >
                        Điền
                      </button>
                      <button
                        type="button"
                        disabled={submitting || isMutating || !apiOnline}
                        onClick={() => void handleQuickLogin(account)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0F1115] px-3 py-1 text-[11px] font-medium text-white transition hover:bg-[#232730] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Zap className="h-3 w-3" />
                        <span>Vào ngay</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </main>

      {/* Quiet footer */}
      <footer className="relative z-10 px-4 pb-6 text-center text-xs text-[#6B7280]">
        Tài khoản do Quản trị viên cấp phát · Không hỗ trợ tự đăng ký
      </footer>
    </div>
  );
}
