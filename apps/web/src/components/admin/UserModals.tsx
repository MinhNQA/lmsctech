'use client';

import {
  BulkImportUserRow,
  BulkImportUsersResultDto,
  DEMO_DEFAULT_PASSWORD,
  PASSWORD_MIN_LENGTH,
  PublicUser,
  ROLE_LABELS,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

const ALL_ROLES: readonly UserRole[] = [
  UserRole.STUDENT,
  UserRole.LECTURER,
  UserRole.CONTENT_MANAGER,
  UserRole.ACADEMIC_STAFF,
  UserRole.ADMIN,
];

function isValidPasswordPolicy(pw: string): boolean {
  return pw.length >= PASSWORD_MIN_LENGTH && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

/* -------------------------------------------------------------------------- */
/* 1. Create / Edit User Modal                                                */
/* -------------------------------------------------------------------------- */

interface UserFormModalProps {
  open: boolean;
  editingUser: PublicUser | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function UserFormModal({
  open,
  editingUser,
  onClose,
  onSuccess,
}: UserFormModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.STUDENT);
  const [studentCode, setStudentCode] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState<UserStatus>(UserStatus.ACTIVE);
  const [unlock, setUnlock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    if (editingUser) {
      setUsername(editingUser.username);
      setFullName(editingUser.fullName);
      setEmail(editingUser.email);
      setPassword('');
      setRole(editingUser.role);
      setStudentCode(editingUser.studentCode ?? '');
      setPhone(editingUser.phone ?? '');
      setAddress(editingUser.address ?? '');
      setStatus(editingUser.status);
      setUnlock(false);
    } else {
      setUsername('');
      setFullName('');
      setEmail('');
      setPassword(DEMO_DEFAULT_PASSWORD);
      setRole(UserRole.STUDENT);
      setStudentCode('');
      setPhone('');
      setAddress('');
      setStatus(UserStatus.ACTIVE);
      setUnlock(false);
    }
  }, [editingUser, open]);

  if (!open) {
    return null;
  }

  const isLocked = Boolean(
    editingUser?.lockedUntil &&
      new Date(editingUser.lockedUntil).getTime() > Date.now(),
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!editingUser && !username.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!fullName.trim() || !email.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên và email.');
      return;
    }
    if (!editingUser && !isValidPasswordPolicy(password)) {
      setErrorMsg(
        `Mật khẩu phải có tối thiểu ${PASSWORD_MIN_LENGTH} ký tự, gồm cả chữ cái và chữ số.`,
      );
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await provider.users.update(editingUser.id, {
          fullName: fullName.trim(),
          email: email.trim(),
          role,
          studentCode: studentCode.trim() || undefined,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          status,
          unlock: unlock || undefined,
        });
        toast.success(`Đã cập nhật tài khoản ${editingUser.username}.`);
      } else {
        await provider.users.create({
          username: username.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role,
          studentCode: studentCode.trim() || undefined,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          status,
        });
        toast.success(`Đã tạo tài khoản ${username.trim()} thành công.`);
      }
      syncLocalCounts();
      onSuccess();
      onClose();
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu thông tin tài khoản.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingUser
                ? `Chỉnh sửa tài khoản: ${editingUser.username}`
                : 'Tạo tài khoản người dùng mới'}
            </h3>
            <p className="text-xs text-slate-500">
              {editingUser
                ? 'Cập nhật thông tin, vai trò RBAC hoặc trạng thái hoạt động (BR-28, BR-29).'
                : 'Tài khoản do Admin cấp phát nội bộ.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tên đăng nhập <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingUser)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: sv.hung"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Họ và tên <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn Hùng"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email <span className="text-red-600">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="user@ctech.edu.vn"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Vai trò (Role) <span className="text-red-600">*</span>
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {ALL_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {ROLE_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!editingUser ? (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Mật khẩu khởi tạo <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Tối thiểu {PASSWORD_MIN_LENGTH} ký tự, gồm chữ cái và chữ số.
              </p>
            </div>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Mã sinh viên
              </label>
              <input
                type="text"
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
                placeholder="SV002"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Trạng thái
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as UserStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value={UserStatus.ACTIVE}>Hoạt động (ACTIVE)</option>
                <option value={UserStatus.INACTIVE}>Vô hiệu hóa (INACTIVE)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Địa chỉ
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          {isLocked ? (
            <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={unlock}
                onChange={(e) => setUnlock(e.target.checked)}
                className="h-4 w-4 rounded border-amber-400 text-ptit-red-700"
              />
              <span>
                Tài khoản đang bị khóa tạm thời — tích chọn để{' '}
                <strong>mở khóa đăng nhập ngay</strong>.
              </span>
            </label>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>{editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Reset Password Modal                                                    */
/* -------------------------------------------------------------------------- */

interface ResetPasswordModalProps {
  user: PublicUser | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function ResetPasswordModal({
  user,
  onClose,
  onSuccess,
}: ResetPasswordModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
    }
  }, [user]);

  if (!user) {
    return null;
  }

  const validPolicy = isValidPasswordPolicy(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!validPolicy) {
      setErrorMsg(
        `Mật khẩu phải có tối thiểu ${PASSWORD_MIN_LENGTH} ký tự, gồm chữ cái và chữ số.`,
      );
      return;
    }
    if (!matches) {
      setErrorMsg('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setSaving(true);
    try {
      await provider.users.resetPassword(user.id, { newPassword });
      syncLocalCounts();
      toast.success(`Đã đặt lại mật khẩu cho ${user.username}.`);
      onSuccess();
      onClose();
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể đặt lại mật khẩu.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Đặt lại mật khẩu
            </h3>
            <p className="text-xs text-slate-500">
              Tài khoản: <strong>{user.fullName}</strong> (<code>{user.username}</code>)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Mật khẩu mới <span className="text-red-600">*</span>
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Xác nhận mật khẩu mới <span className="text-red-600">*</span>
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <p className="text-[11px] text-slate-500">
            Chính sách: tối thiểu {PASSWORD_MIN_LENGTH} ký tự, có chữ cái và chữ số.
          </p>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !validPolicy || !matches}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>Đặt lại mật khẩu</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Bulk Import CSV Modal (UC03)                                            */
/* -------------------------------------------------------------------------- */

const SAMPLE_CSV = `username,fullName,email,role,studentCode,password
sv.lan,Nguyễn Thị Lan,sv.lan@ctech.edu.vn,STUDENT,SV101,Demo@123
sv.hoang,Trần Minh Hoàng,sv.hoang@ctech.edu.vn,STUDENT,SV102,Demo@123
gv.binh,ThS. Lê Văn Bình,gv.binh@ctech.edu.vn,LECTURER,,Demo@123`;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvToUserRows(csvText: string): BulkImportUserRow[] {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return [];
  }
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return [];
  }

  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.includes('username') ||
    firstCols.includes('email') ||
    firstCols.includes('fullname');

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const colIndex = (name: string, fallbackIdx: number): number => {
    if (!hasHeader) {
      return fallbackIdx;
    }
    const idx = firstCols.indexOf(name.toLowerCase());
    return idx >= 0 ? idx : fallbackIdx;
  };

  const idxUsername = colIndex('username', 0);
  const idxFullName = colIndex('fullname', 1);
  const idxEmail = colIndex('email', 2);
  const idxRole = colIndex('role', 3);
  const idxStudentCode = colIndex('studentcode', 4);
  const idxPassword = colIndex('password', 5);

  return dataLines.map((line, index) => {
    const cols = parseCsvLine(line);
    const studentCodeVal = cols[idxStudentCode] ?? '';
    const passwordVal = cols[idxPassword] ?? '';
    return {
      rowNumber: index + 1,
      username: cols[idxUsername] ?? '',
      fullName: cols[idxFullName] ?? '',
      email: cols[idxEmail] ?? '',
      role: cols[idxRole] ?? UserRole.STUDENT,
      studentCode: studentCodeVal || undefined,
      password: passwordVal || undefined,
    };
  });
}

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function BulkImportModal({
  open,
  onClose,
  onSuccess,
}: BulkImportModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [previewResult, setPreviewResult] = useState<BulkImportUsersResultDto | null>(
    null,
  );
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedRows = useMemo(() => parseCsvToUserRows(csvText), [csvText]);

  useEffect(() => {
    if (open) {
      setPreviewResult(null);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const content = await file.text();
    setCsvText(content);
    setPreviewResult(null);
    setErrorMsg(null);
    event.target.value = '';
  };

  const handleDryRun = async () => {
    setErrorMsg(null);
    if (parsedRows.length === 0) {
      setErrorMsg('Không có dòng dữ liệu hợp lệ nào trong nội dung CSV.');
      return;
    }

    setRunning(true);
    try {
      const result = await provider.users.bulkImport({
        rows: parsedRows,
        dryRun: true,
      });
      setPreviewResult(result);
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể kiểm tra dữ liệu CSV.';
      setErrorMsg(msg);
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!previewResult || previewResult.validCount === 0) {
      return;
    }

    setRunning(true);
    setErrorMsg(null);
    try {
      const result = await provider.users.bulkImport({
        rows: parsedRows,
        dryRun: false,
      });
      syncLocalCounts();
      toast.success(
        `Đã import thành công ${result.createdCount}/${result.totalRows} tài khoản.`,
      );
      onSuccess();
      onClose();
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Import tài khoản thất bại.';
      setErrorMsg(msg);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Import hàng loạt tài khoản từ CSV (UC03)
            </h3>
            <p className="text-xs text-slate-500">
              Định dạng cột:{' '}
              <code className="font-mono text-ptit-red-700">
                username,fullName,email,role,studentCode,password
              </code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5 text-ptit-red-700" />
            <span>Chọn file .CSV</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_CSV);
                setPreviewResult(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Nạp CSV mẫu</span>
            </button>
            <span className="text-xs text-slate-500">
              Phát hiện: <strong>{parsedRows.length}</strong> dòng
            </span>
          </div>
        </div>

        <textarea
          rows={6}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreviewResult(null);
          }}
          placeholder="Dán dữ liệu CSV tại đây..."
          className="mt-3 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-ptit-red-600 focus:bg-white focus:outline-none"
        />

        {errorMsg ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {previewResult ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone="neutral"
                label={`Tổng: ${previewResult.totalRows} dòng`}
              />
              <StatusBadge
                tone="success"
                label={`Hợp lệ: ${previewResult.validCount}`}
              />
              <StatusBadge
                tone={previewResult.errorCount > 0 ? 'danger' : 'neutral'}
                label={`Lỗi: ${previewResult.errorCount}`}
              />
            </div>

            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Username</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Trạng thái</th>
                    <th className="px-3 py-2">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {previewResult.rows.map((row) => (
                    <tr key={`${row.rowNumber}-${row.username}`}>
                      <td className="px-3 py-2 font-mono text-slate-500">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-slate-900">
                        {row.username || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.email || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Hợp lệ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <XCircle className="h-3.5 w-3.5" />
                            Lỗi
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-red-700">
                        {row.errors.length > 0 ? row.errors.join('; ') : 'Sẵn sàng import'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={running || parsedRows.length === 0}
            onClick={() => void handleDryRun()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ptit-red-300 bg-ptit-red-50 px-4 py-2 text-xs font-semibold text-ptit-red-800 hover:bg-ptit-red-100 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Kiểm tra (Dry-Run)</span>
          </button>
          <button
            type="button"
            disabled={running || !previewResult || previewResult.validCount === 0}
            onClick={() => void handleConfirmImport()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>
              Xác nhận Import
              {previewResult && previewResult.validCount > 0
                ? ` (${previewResult.validCount})`
                : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
