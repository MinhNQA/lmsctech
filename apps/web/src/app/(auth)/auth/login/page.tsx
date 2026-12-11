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

function AntigravityPrismMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="mx-auto h-8 w-8"
    >
      <rect
        x="11"
        y="4"
        width="10"
        height="10"
        rx="3"
        transform="rotate(45 16 9)"
        fill="#4285F4"
      />
      <rect
        x="18"
        y="11"
        width="10"
        height="10"
        rx="3"
        transform="rotate(45 23 16)"
        fill="#34A853"
      />
      <rect
        x="11"
        y="18"
        width="10"
        height="10"
        rx="3"
        transform="rotate(45 16 23)"
        fill="#FBBC05"
      />
      <rect
        x="4"
        y="11"
        width="10"
        height="10"
        rx="3"
        transform="rotate(45 9 16)"
        fill="#EA4335"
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

  const handleForgotPassword = () => {
    toast.info(
      'Vui lòng liên hệ Quản trị viên (Admin) để đặt lại mật khẩu tài khoản nội bộ.',
      'Quên mật khẩu?',
    );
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
    <div className="relative flex min-h-[calc(100vh-44px)] w-full items-center justify-center overflow-hidden bg-white px-4 py-8 text-[#0F1115]">
      <AntigravityField />

      {/* Subtle floating API indicator */}
      <div className="fixed right-5 top-14 z-10 inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white/85 px-3 py-1 text-xs font-medium text-[#5F6368] shadow-sm backdrop-blur-md">
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            apiOnline ? 'bg-[#34A853]' : 'bg-amber-500'
          }`}
        />
        <span>{apiOnline ? 'API trực tuyến' : 'API ngoại tuyến'}</span>
      </div>

      {/* Centered subtle-green minimalist login card */}
      <main className="relative z-10 flex w-full items-center justify-center">
        <section
          aria-label="Biểu mẫu đăng nhập"
          className="w-full max-w-[400px] rounded-[24px] border border-emerald-600/[0.14] bg-[#F4FBF6]/[0.92] px-8 py-10 shadow-[0_12px_32px_rgba(0,0,0,0.05),0_4px_20px_rgba(52,168,83,0.07)] backdrop-blur-md"
        >
          <div className="text-center">
            <AntigravityPrismMark />
            <h1 className="mt-3 text-[22px] font-semibold tracking-[-0.02em] text-[#0F1115]">
              Đăng nhập
            </h1>
            <p className="mt-1 text-xs text-[#5F6368]">
              Tiếp tục vào không gian học tập LMS CTech
            </p>
          </div>

          {isAuthenticated && currentUser ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/95 px-3.5 py-2.5 text-xs text-emerald-950">
              <span className="truncate">
                Đang đăng nhập: <strong>{currentUser.fullName}</strong>
              </span>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
              >
                <span>Vào cổng</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}

          {authError ? (
            <div
              role="alert"
              className={`mt-5 flex items-start gap-2.5 rounded-2xl border p-3 text-xs ${
                isLockedBanner
                  ? 'border-red-200 bg-red-50/95 text-red-900'
                  : isInactiveBanner
                    ? 'border-orange-200 bg-orange-50/95 text-orange-900'
                    : 'border-amber-200 bg-amber-50/95 text-amber-950'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold">
                  {isLockedBanner
                    ? 'Tài khoản bị khóa tạm thời'
                    : isInactiveBanner
                      ? 'Tài khoản đang bị vô hiệu hóa'
                      : 'Xác thực không thành công'}
                </p>
                <p className="mt-0.5 leading-relaxed">{authError.message}</p>
                {isLockedBanner && authError.lockedUntil ? (
                  <p className="mt-1 font-medium">
                    Mở khóa lúc:{' '}
                    {new Date(authError.lockedUntil).toLocaleString('vi-VN')}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="sr-only">
                Email hoặc tên đăng nhập
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Email hoặc tên đăng nhập"
                className="w-full rounded-xl border border-emerald-900/[0.12] bg-white/95 px-4 py-3 text-sm text-[#0F1115] placeholder:text-[#7A828C] transition focus:border-[#2E9E5B] focus:outline-none focus:ring-4 focus:ring-emerald-500/[0.12]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="sr-only">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  className="w-full rounded-xl border border-emerald-900/[0.12] bg-white/95 py-3 pl-4 pr-11 text-sm text-[#0F1115] placeholder:text-[#7A828C] transition focus:border-[#2E9E5B] focus:outline-none focus:ring-4 focus:ring-emerald-500/[0.12]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-neutral-400 transition hover:bg-emerald-50 hover:text-emerald-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-[#6B7280]">
                  Khóa {LOGIN_LOCKOUT_MINUTES}p sau {LOGIN_LOCKOUT_THRESHOLD} lần sai
                </span>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="font-medium text-[#1F7A45] transition hover:text-[#155E34] hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || isMutating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1E8E3E] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#177833] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <span>Tiếp tục</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex flex-col items-center gap-2">
            <button
              type="button"
              aria-expanded={showDemoTray}
              onClick={() => setShowDemoTray((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-[#1F7A45] transition hover:bg-emerald-500/10"
            >
              <span>Tài khoản dùng thử (5 vai trò)</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  showDemoTray ? 'rotate-180' : ''
                }`}
              />
            </button>

            {!showDemoTray ? (
              <p className="text-[11px] text-[#6B7280]">
                Tài khoản do Quản trị viên cấp phát · Không tự đăng ký
              </p>
            ) : null}
          </div>

          {showDemoTray ? (
            <div className="mt-3 border-t border-emerald-900/[0.08] pt-3">
              <div className="flex items-center justify-between text-[11px] text-[#5F6368]">
                <span className="font-medium text-[#0F1115]">Chọn vai trò</span>
                <span>
                  Mật khẩu:{' '}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F1115]">
                    Demo@123
                  </code>
                </span>
              </div>

              <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                {DEMO_ACCOUNTS.map((account) => (
                  <div
                    key={account.role}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-900/[0.08] bg-white/90 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#0F1115]">
                          {ROLE_LABELS[account.role]}
                        </span>
                        <code className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800">
                          {account.username}
                        </code>
                      </div>
                      <p className="truncate text-[11px] text-[#5F6368]">
                        {account.fullName}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={submitting || isMutating}
                        onClick={() => handleQuickFill(account)}
                        className="rounded-full border border-black/[0.08] bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-medium text-[#0F1115] transition hover:bg-[#E8EAED] disabled:opacity-50"
                      >
                        Điền
                      </button>
                      <button
                        type="button"
                        disabled={submitting || isMutating || !apiOnline}
                        onClick={() => void handleQuickLogin(account)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1E8E3E] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#177833] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Zap className="h-3 w-3" />
                        <span>Vào</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
