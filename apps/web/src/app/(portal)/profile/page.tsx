'use client';

import {
  PASSWORD_MIN_LENGTH,
  ROLE_LABELS,
  UserStatus,
} from '@lms/shared';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function ProfilePage() {
  const toast = useToast();
  const { currentUser, isMutating, updateProfile, changePassword } = useDataProvider();

  // Card 1: Profile form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Card 2: Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.fullName ?? '');
      setEmail(currentUser.email ?? '');
      setPhone(currentUser.phone ?? '');
      setAddress(currentUser.address ?? '');
      setProfileError(null);
    }
  }, [currentUser]);

  const policyChecks = useMemo(() => {
    const hasMinLength = newPassword.length >= PASSWORD_MIN_LENGTH;
    const hasLetter = /[A-Za-z]/.test(newPassword);
    const hasDigit = /\d/.test(newPassword);
    const matchesConfirm =
      newPassword.length > 0 && newPassword === confirmPassword;
    return {
      hasMinLength,
      hasLetter,
      hasDigit,
      matchesConfirm,
      allValid: hasMinLength && hasLetter && hasDigit && matchesConfirm,
    };
  }, [newPassword, confirmPassword]);

  if (!currentUser) {
    return null;
  }

  const handleProfileSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setProfileError('Họ và tên không được để trống.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setProfileError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    setProfileSaving(true);
    setProfileError(null);
    try {
      await updateProfile({
        fullName: trimmedName,
        email: trimmedEmail,
        phone: phone.trim(),
        address: address.trim(),
      });
      toast.success('Đã cập nhật thông tin hồ sơ cá nhân.');
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cập nhật hồ sơ cá nhân.';
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentPassword) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!policyChecks.allValid) {
      setPasswordError('Mật khẩu mới chưa đáp ứng đủ chính sách bảo mật.');
      return;
    }

    setPasswordSaving(true);
    setPasswordError(null);
    try {
      await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Đổi mật khẩu thành công.');
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại.';
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Card 1: Personal Profile */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
                SCR-02 · Hồ sơ cá nhân
              </span>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                Thông tin tài khoản &amp; Liên hệ
              </h2>
            </div>
            <StatusBadge
              tone={currentUser.status === UserStatus.ACTIVE ? 'success' : 'danger'}
              withDot
              label={
                currentUser.status === UserStatus.ACTIVE
                  ? 'Đang hoạt động'
                  : 'Vô hiệu hóa'
              }
            />
          </div>

          {/* Read-only identity metadata */}
          <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Tên đăng nhập
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {currentUser.username}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Vai trò hệ thống
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-ptit-red-700">
                <ShieldCheck className="h-4 w-4" />
                <span>{ROLE_LABELS[currentUser.role]}</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Mã sinh viên
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {currentUser.studentCode || '—'}
              </p>
            </div>
          </div>

          {profileError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          ) : null}

          <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-fullName"
                  className="block text-sm font-medium text-slate-700"
                >
                  Họ và tên <span className="text-red-600">*</span>
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email <span className="text-red-600">*</span>
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-sm font-medium text-slate-700"
                >
                  Số điện thoại
                </label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ví dụ: 0912345678"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-address"
                  className="block text-sm font-medium text-slate-700"
                >
                  Địa chỉ liên hệ
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="profile-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Ví dụ: Hà Đông, Hà Nội"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="submit"
                disabled={profileSaving || isMutating}
                className="inline-flex items-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {profileSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Lưu thông tin</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Change Password */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
              Bảo mật tài khoản
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Đổi mật khẩu
            </h2>
          </div>

          {passwordError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          ) : null}

          <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="pw-current"
                className="block text-sm font-medium text-slate-700"
              >
                Mật khẩu hiện tại <span className="text-red-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="pw-current"
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((prev) => !prev)}
                  aria-label="Hiện/ẩn mật khẩu hiện tại"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pw-new"
                className="block text-sm font-medium text-slate-700"
              >
                Mật khẩu mới <span className="text-red-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="pw-new"
                  type={showNewPw ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((prev) => !prev)}
                  aria-label="Hiện/ẩn mật khẩu mới"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pw-confirm"
                className="block text-sm font-medium text-slate-700"
              >
                Xác nhận mật khẩu mới <span className="text-red-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="pw-confirm"
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 focus:border-ptit-red-600 focus:outline-none focus:ring-2 focus:ring-ptit-red-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((prev) => !prev)}
                  aria-label="Hiện/ẩn xác nhận mật khẩu"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Live Policy Checklist */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">
                Yêu cầu chính sách mật khẩu:
              </p>
              <ul className="mt-2 space-y-1.5">
                <PolicyRow
                  ok={policyChecks.hasMinLength}
                  label={`Tối thiểu ${PASSWORD_MIN_LENGTH} ký tự`}
                />
                <PolicyRow
                  ok={policyChecks.hasLetter && policyChecks.hasDigit}
                  label="Bao gồm cả chữ cái và chữ số"
                />
                <PolicyRow
                  ok={policyChecks.matchesConfirm}
                  label="Mật khẩu xác nhận trùng khớp"
                />
              </ul>
            </div>

            <button
              type="submit"
              disabled={passwordSaving || isMutating || !currentPassword || !policyChecks.allValid}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {passwordSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang cập nhật...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Cập nhật mật khẩu</span>
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

function PolicyRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li
      className={`flex items-center gap-2 ${
        ok ? 'font-medium text-emerald-700' : 'text-slate-500'
      }`}
    >
      <CheckCircle2
        className={`h-3.5 w-3.5 shrink-0 ${
          ok ? 'text-emerald-600' : 'text-slate-300'
        }`}
      />
      <span>{label}</span>
    </li>
  );
}
