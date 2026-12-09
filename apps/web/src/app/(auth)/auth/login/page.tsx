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
  BookOpenCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  ShieldAlert,
  User,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

interface LoginErrorBanner {
  statusCode?: number;
  code?: string;
  message: string;
  lockedUntil?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const {
    apiOnline,
    systemState,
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
    <div className="min-h-[calc(100vh-44px)] bg-slate-100 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:grid-cols-12">
        {/* Left: PTIT-inspired crimson academic panel */}
        <section className="relative flex flex-col justify-between bg-gradient-to-br from-ptit-red-800 via-ptit-red-700 to-ptit-red-900 p-8 text-white lg:col-span-5 lg:p-10">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/95 text-lg font-extrabold text-ptit-red-800 shadow-md">
                CT
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-ptit-red-100">
                  Học viện Công nghệ
                </p>
                <h1 className="text-xl font-bold tracking-tight">LMS CTech v0.1</h1>
              </div>
            </div>

            <div className="mt-8 space-y-4">
              <h2 className="text-2xl font-bold leading-snug">
                Hệ thống Quản lý Học tập &amp; Đánh giá Trực tuyến
              </h2>
              <p className="text-sm leading-relaxed text-ptit-red-100">
                Nền tảng đào tạo tín chỉ chuẩn hóa quy trình giảng dạy, kiểm soát tiến
                độ học tập và lưu vết kiểm toán toàn diện.
              </p>
            </div>

            <ul className="mt-8 space-y-3 text-sm text-ptit-red-50">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Video Gate thông minh (yêu cầu đạt ≥ 80% thời lượng thực xem).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Thi trắc nghiệm tính giờ máy chủ &amp; nộp bài tập tự luận có lịch
                  sử sửa điểm.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Chế độ kép Dual-Mode: chuyển đổi linh hoạt DB+FE+BE và
                  LocalStorage+BE.
                </span>
              </li>
            </ul>
          </div>

          <div className="mt-8 rounded-xl border border-white/20 bg-black/15 p-4 text-xs leading-relaxed text-ptit-red-100">
            <div className="flex items-center gap-2 font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-amber-300" />
              <span>Quy định cấp tài khoản nội bộ</span>
            </div>
            <p className="mt-1">
              Hệ thống <strong>không hỗ trợ tự đăng ký</strong>. Sinh viên và giảng
              viên sử dụng tài khoản do Quản trị viên (Admin) khởi tạo và cấp phát.
            </p>
          </div>
        </section>

        {/* Right: Clean white login card */}
        <section className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
                  SCR-01 · Cổng Đăng nhập
                </span>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  Đăng nhập hệ thống
                </h2>
              </div>
              <StatusBadge
                tone={apiOnline ? 'success' : 'warning'}
                withDot
                label={
                  apiOnline
                    ? `API Online (v${systemState?.stateVersion ?? 0})`
                    : 'API Offline'
                }
              />
            </div>

            {isAuthenticated && currentUser ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
                <span>
                  Đang đăng nhập: <strong>{currentUser.fullName}</strong> (
                  {ROLE_LABELS[currentUser.role]})
                </span>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                >
                  <span>Vào Cổng thông tin</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : null}

            {authError ? (
              <div
                role="alert"
                className={`mt-5 flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
                  isLockedBanner
                    ? 'border-red-300 bg-red-50 text-red-900'
                    : isInactiveBanner
                      ? 'border-orange-300 bg-orange-50 text-orange-900'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">
                    {isLockedBanner
                      ? 'Tài khoản bị khóa tạm thời (423 Locked)'
                      : isInactiveBanner
                        ? 'Tài khoản đang bị vô hiệu hóa (403 Forbidden)'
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

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-slate-700"
                >
                  Tên đăng nhập hoặc Email
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ví dụ: sv.minh"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Mật khẩu
                  </label>
                  <span className="text-xs text-slate-500">
                    Khóa sau {LOGIN_LOCKOUT_THRESHOLD} lần sai ({LOGIN_LOCKOUT_MINUTES}{' '}
                    phút)
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting || isMutating}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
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
              </div>
            </form>

            {/* Quick-fill & Quick-Login demo credentials */}
            <div className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Tài khoản Demo 5 vai trò (Mật khẩu: <code>Demo@123</code>)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Tự động Seed nếu chưa có dữ liệu
                </span>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <div
                    key={account.role}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {ROLE_LABELS[account.role]}
                        </span>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                          {account.username}
                        </code>
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-700">
                        {account.fullName}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                        {account.note}
                      </p>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={submitting || isMutating}
                        onClick={() => handleQuickFill(account)}
                        className="flex-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        Điền mẫu
                      </button>
                      <button
                        type="button"
                        disabled={submitting || isMutating || !apiOnline}
                        onClick={() => void handleQuickLogin(account)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-ptit-red-700 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Zap className="h-3 w-3" />
                        <span>Đăng nhập nhanh</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            LMS CTech v0.1 · Xác thực JWT &amp; Tự động gia hạn phiên làm việc.
          </p>
        </section>
      </div>
    </div>
  );
}
