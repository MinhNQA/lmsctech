'use client';

import {
  ALLOWED_SUPPLEMENT_EXTENSIONS,
  ClassMaterialQuotaDto,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  MAX_CLASS_SUPPLEMENT_BYTES,
  MaterialItem,
  UserRole,
} from '@lms/shared';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  HardDrive,
  Loader2,
  Lock,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { resolveApiAssetUrl } from '@/lib/data-provider/rest-api.provider';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes, isAllowedMaterialExtension } from '@/lib/format';

export default function LecturerClassMaterialsPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classInfo, setClassInfo] = useState<ClassWithDetailsDto | null>(null);
  const [course, setCourse] = useState<CourseEntity | null>(null);
  const [quota, setQuota] = useState<ClassMaterialQuotaDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Upload form
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchMaterials = useCallback(async () => {
    if (!classId || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cls, quotaData] = await Promise.all([
        provider.classes.getById(classId),
        provider.classes.listMaterials(classId),
      ]);
      setClassInfo(cls);
      setQuota(quotaData);
      const courseData = await provider.courses
        .getById(cls.courseId)
        .catch(() => null);
      setCourse(courseData);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải tài liệu bổ trợ của lớp.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, classId, provider.classes, provider.courses]);

  useEffect(() => {
    void fetchMaterials();
  }, [fetchMaterials]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!isAllowedMaterialExtension(file.name)) {
      setUploadError(
        `Định dạng tệp không hợp lệ. Chỉ chấp nhận: ${ALLOWED_SUPPLEMENT_EXTENSIONS.join(', ')}.`,
      );
      setSelectedFile(null);
      event.target.value = '';
      return;
    }
    if (quota && file.size > quota.remainingBytes) {
      setUploadError(
        `Dung lượng tệp (${formatBytes(file.size)}) vượt quá dung lượng còn lại (${formatBytes(quota.remainingBytes)}).`,
      );
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name);
    }
  };

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!classInfo || !selectedFile) {
      setUploadError('Vui lòng chọn tệp tài liệu để tải lên.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const nextQuota = await provider.classes.uploadMaterial(
        classInfo.id,
        selectedFile,
        {
          title: title.trim() || selectedFile.name,
          chapterId: chapterId || undefined,
        },
      );
      setQuota(nextQuota);
      setSelectedFile(null);
      setTitle('');
      setChapterId('');
      syncLocalCounts();
      toast.success('Đã tải lên tài liệu bổ trợ thành công.');
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Tải lên tài liệu thất bại.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMaterial = async (material: MaterialItem) => {
    if (!classInfo) {
      return;
    }
    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn xóa tài liệu "${material.title}"?`,
    );
    if (!confirmed) {
      return;
    }
    try {
      const nextQuota = await provider.classes.removeMaterial(
        classInfo.id,
        material.id,
      );
      setQuota(nextQuota);
      syncLocalCounts();
      toast.success(`Đã xóa tài liệu "${material.title}".`);
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xóa tài liệu.',
      );
    }
  };

  if (currentUser && !canAccess) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ Giảng viên hoặc Quản trị viên mới được quản lý tài liệu bổ trợ lớp học.
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay về Bảng điều khiển</span>
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải tài liệu bổ trợ...
        </span>
      </div>
    );
  }

  if (errorMsg || !classInfo || !quota) {
    return (
      <EmptyState
        title="Không tải được tài liệu lớp"
        description={errorMsg ?? 'Không tìm thấy lớp học phần.'}
        action={
          <Link
            href="/lecturer/classes"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Lớp giảng dạy</span>
          </Link>
        }
      />
    );
  }

  const isClosed = classInfo.status === ClassStatus.CLOSED;
  const maxBytes = quota.maxBytes || MAX_CLASS_SUPPLEMENT_BYTES;
  const usedBytes = quota.usedBytes || 0;
  const remainingBytes = Math.max(0, maxBytes - usedBytes);
  const usedPct = Math.min(100, Math.round((usedBytes / maxBytes) * 100));

  const chapterMap = new Map(
    (course?.chapters ?? []).map((ch) => [ch.id, ch.title]),
  );

  return (
    <div className="space-y-5">
      {/* Header & Quota Progress Bar */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <Link
          href="/lecturer/classes"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Lớp giảng dạy</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                {classInfo.code}
              </span>
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {classInfo.name}
            </h2>
            <p className="text-xs text-slate-600">
              Khóa học: <strong>{classInfo.courseTitle}</strong> · Học kỳ:{' '}
              {classInfo.termCode}
            </p>
          </div>
        </div>

        {/* 500MB Quota Progress Bar */}
        <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
              <HardDrive className="h-4 w-4 text-brand-600" />
              <span>Định mức lưu trữ tài liệu bổ trợ (500 MB)</span>
            </span>
            <span className="font-mono font-semibold text-slate-800">
              Đã dùng {formatBytes(usedBytes)} / 500 MB — Còn lại{' '}
              <span className="text-brand-700">
                {formatBytes(remainingBytes)}
              </span>
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-100">
            <div
              className={`h-full rounded-full transition-all ${
                usedPct >= 95
                  ? 'bg-rose-600'
                  : usedPct >= 80
                    ? 'bg-sun-400'
                    : 'bg-brand-600'
              }`}
              style={{ width: `${usedPct}%` }}
            />
          </div>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Lock className="h-4 w-4 shrink-0 text-sun-700" />
            <span>
              <strong>Lớp đã đóng — Chỉ xem:</strong> Không thể tải lên
              hoặc xóa tài liệu bổ trợ khi lớp đã kết thúc.
            </span>
          </div>
        ) : null}
      </section>

      {/* Multipart Upload Form */}
      {!isClosed ? (
        <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Upload className="h-4 w-4 text-brand-600" />
            <span>Tải lên tài liệu bổ trợ mới</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Hỗ trợ định dạng: {ALLOWED_SUPPLEMENT_EXTENSIONS.join(', ')} (kiểm tra
            định dạng và chữ ký tệp ở máy chủ).
          </p>

          <form onSubmit={(e) => void handleUpload(e)} className="mt-4 space-y-3.5">
            {uploadError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tiêu đề tài liệu
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Tự động lấy tên tệp nếu để trống"
                  className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Gắn vào Chương (tùy chọn)
                </label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                >
                  <option value="">-- Tài liệu chung toàn lớp --</option>
                  {(course?.chapters ?? []).map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/30 px-4 py-5 text-center transition hover:border-brand-400 hover:bg-brand-50/70">
                <Upload className="h-6 w-6 text-brand-600" />
                <span className="mt-2 text-xs font-semibold text-slate-800">
                  {selectedFile
                    ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                    : 'Nhấn để chọn tệp tài liệu (.pdf, .ppt, .pptx, .doc, .docx)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.ppt,.pptx,.doc,.docx"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>Tải lên tài liệu</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Materials List */}
      <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileText className="h-4 w-4 text-brand-600" />
            <span>Danh sách tài liệu bổ trợ ({quota.materials.length})</span>
          </h3>
        </div>

        {quota.materials.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Chưa có tài liệu bổ trợ nào"
              description="Giảng viên có thể tải lên slide, đề cương hoặc tài liệu tham khảo cho lớp học phần."
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {quota.materials.map((mat) => (
              <li
                key={mat.id}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {mat.title}
                    </p>
                    {mat.chapterId && chapterMap.get(mat.chapterId) ? (
                      <StatusBadge
                        tone="brand"
                        label={chapterMap.get(mat.chapterId) ?? ''}
                      />
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Dung lượng: <strong>{formatBytes(mat.sizeBytes)}</strong>
                    {mat.uploadedAt
                      ? ` · Tải lên: ${new Date(mat.uploadedAt).toLocaleString('vi-VN')}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={resolveApiAssetUrl(mat.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    <Download className="h-3.5 w-3.5 text-brand-600" />
                    <span>Tải về</span>
                  </a>
                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteMaterial(mat)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa</span>
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
