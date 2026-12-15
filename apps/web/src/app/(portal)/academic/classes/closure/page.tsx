'use client';

import {
  ClassClosurePreviewDto,
  ClassStatus,
  ClassWithDetailsDto,
  UserRole,
} from '@lms/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function ClassClosurePage() {
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [preview, setPreview] = useState<ClassClosurePreviewDto | null>(null);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canCloseClass =
    currentUser?.role === UserRole.ACADEMIC_STAFF ||
    currentUser?.role === UserRole.ADMIN;
  const isLecturerPreview = currentUser?.role === UserRole.LECTURER;
  const canAccess = canCloseClass || isLecturerPreview;

  const fetchClasses = useCallback(async () => {
    if (!canAccess || !currentUser) {
      setLoadingClasses(false);
      return;
    }
    setLoadingClasses(true);
    setErrorMsg(null);
    try {
      const list = await provider.classes.list(
        currentUser.role === UserRole.LECTURER ? { scope: 'teaching' } : undefined,
      );
      setClasses(list);
      const queryClassId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('classId')
          : null;
      setSelectedClassId((prev) => {
        if (queryClassId && list.some((c) => c.id === queryClassId)) {
          return queryClassId;
        }
        if (prev && list.some((c) => c.id === prev)) {
          return prev;
        }
        const readyDemo = list.find((c) => c.id === 'cls-db201-ready');
        return readyDemo?.id ?? list[0]?.id ?? '';
      });
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách lớp học phần.',
      );
    } finally {
      setLoadingClasses(false);
    }
  }, [canAccess, currentUser, provider.classes]);

  const fetchPreview = useCallback(
    async (classId: string) => {
      if (!canAccess || !classId) {
        setPreview(null);
        return;
      }
      setLoadingPreview(true);
      setErrorMsg(null);
      try {
        const data = await provider.analytics.getClosurePreview(classId);
        setPreview(data);
      } catch (error) {
        setPreview(null);
        setErrorMsg(
          error instanceof ClientApiError
            ? error.message
            : 'Không thể tải dữ liệu kiểm tra đóng lớp.',
        );
      } finally {
        setLoadingPreview(false);
      }
    },
    [canAccess, provider.analytics],
  );

  useEffect(() => {
    void fetchClasses();
  }, [fetchClasses]);

  useEffect(() => {
    if (selectedClassId) {
      void fetchPreview(selectedClassId);
    }
  }, [fetchPreview, selectedClassId]);

  const handleExportExcel = async () => {
    if (!selectedClassId || !preview) {
      return;
    }
    setExporting(true);
    try {
      await provider.analytics.exportGradesExcel(
        selectedClassId,
        `bang-diem-${preview.classInfo.code}.xlsx`,
      );
      toast.success('Đã xuất và tải xuống tệp bảng điểm Excel (.xlsx).');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xuất bảng điểm Excel.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmClose = async () => {
    if (!selectedClassId || !canCloseClass) {
      return;
    }
    setClosing(true);
    try {
      await provider.analytics.closeClass(selectedClassId);
      syncLocalCounts();
      setConfirmOpen(false);
      toast.success('Đã đóng lớp học phần thành công.');
      await Promise.all([fetchClasses(), fetchPreview(selectedClassId)]);
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể đóng lớp học phần.',
      );
    } finally {
      setClosing(false);
    }
  };

  const quizBlockersCount = useMemo(
    () => (preview?.blockers ?? []).filter((b) => b.itemType === 'QUIZ').length,
    [preview?.blockers],
  );
  const assignmentBlockersCount = useMemo(
    () => (preview?.blockers ?? []).filter((b) => b.itemType === 'ASSIGNMENT').length,
    [preview?.blockers],
  );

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
          Chỉ tài khoản <strong>Giáo vụ</strong>, <strong>Quản trị viên</strong> hoặc{' '}
          <strong>Giảng viên (chế độ xem trước)</strong> mới có quyền truy cập màn hình Đóng lớp &amp; Xuất điểm.
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay về Bảng điều khiển</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controls & Class Selector (Hidden when printing) */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm print:hidden">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Kiểm tra Điều kiện, Chốt điểm &amp; Đóng lớp
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              {preview?.classInfo
                ? `${preview.classInfo.code} — ${preview.classInfo.name}`
                : 'Chọn lớp học phần để kiểm tra chốt điểm'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectedClassId && void fetchPreview(selectedClassId)}
              disabled={!selectedClassId || loadingPreview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingClasses || loadingPreview ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={!preview || exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>Xuất bảng điểm Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!preview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>In / Xuất PDF</span>
            </button>

            {canCloseClass ? (
              <button
                type="button"
                disabled={!preview || closing}
                onClick={() => {
                  if (!preview) return;
                  if (preview.alreadyClosed) {
                    toast.error('Lớp học phần này đã được đóng vĩnh viễn và đang ở chế độ chỉ xem.');
                    return;
                  }
                  if (!preview.canClose) {
                    toast.error(
                      `Không thể đóng lớp do vẫn còn ${preview.blockers.length} hạng mục chưa hoàn tất chấm hoặc công bố điểm.`,
                    );
                    return;
                  }
                  setConfirmOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition ${
                  !preview || preview.alreadyClosed || !preview.canClose
                    ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    : 'bg-brand-600 text-white hover:bg-brand-700'
                } disabled:opacity-45`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{preview?.alreadyClosed ? 'Lớp đã đóng' : 'Đóng lớp'}</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="closure-class-select"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Chọn lớp học phần
            </label>
            <select
              id="closure-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              {classes.length === 0 ? (
                <option value="">Không có lớp học phần nào</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    [{cls.code}] {cls.name} —{' '}
                    {cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                  </option>
                ))
              )}
            </select>
          </div>

          {preview?.classInfo ? (
            <div className="flex flex-col justify-end rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Giảng viên:</span>
                <span className="font-semibold text-slate-800">
                  {preview.classInfo.lecturerName}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-slate-500">Học kỳ / Sĩ số:</span>
                <span className="font-mono font-semibold text-slate-800">
                  {preview.classInfo.termCode} · {preview.classInfo.enrolledCount} SV
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {isLecturerPreview ? (
          <div className="mt-3 rounded-xl border border-brand-200 bg-sun-50 px-4 py-2.5 text-xs text-slate-800">
            <strong>Chế độ xem trước (Giảng viên):</strong> Bạn có thể kiểm tra điều kiện đóng lớp,
            xuất bảng điểm Excel hoặc in PDF. Chỉ tài khoản <strong>Giáo vụ</strong> hoặc{' '}
            <strong>Quản trị viên</strong> mới được thực hiện thao tác <strong>Đóng lớp</strong>.
          </div>
        ) : null}
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {!loadingClasses && classes.length === 0 ? (
        <EmptyState
          title="Chưa có lớp học phần nào"
          description="Nhấn Nạp dữ liệu mẫu ở góc dưới phải hoặc tạo lớp mới trong mục Quản lý lớp học phần."
          icon={<Lock className="h-6 w-6" />}
        />
      ) : preview ? (
        <>
          {/* Read-Only Banner when alreadyClosed */}
          {preview.alreadyClosed ? (
            <div className="flex items-start gap-3 rounded-2xl border border-slate-300 bg-slate-100 px-5 py-4 text-slate-800 shadow-sm">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Lớp đã đóng — Chỉ xem
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Mọi hoạt động nộp bài, thi trắc nghiệm, sửa điểm và ghi danh đã bị khóa vĩnh viễn.
                  {preview.classInfo.closedAt
                    ? ` Thời điểm đóng lớp: ${new Date(preview.classInfo.closedAt).toLocaleString('vi-VN')}.`
                    : ''}
                </p>
              </div>
            </div>
          ) : null}

          {/* Prerequisite Checklist */}
          <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Điều kiện trước khi Đóng lớp
              </h3>
              <StatusBadge
                tone={
                  preview.alreadyClosed
                    ? 'neutral'
                    : preview.canClose
                      ? 'success'
                      : 'sun'
                }
                withDot
                label={
                  preview.alreadyClosed
                    ? 'Đã đóng lớp'
                    : preview.canClose
                      ? 'Đủ điều kiện đóng lớp'
                      : `Còn ${preview.blockers.length} hạng mục chưa hoàn tất`
                }
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
                {quizBlockersCount === 0 ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="text-xs">
                  <p className="font-bold text-slate-900">Bài kiểm tra</p>
                  <p className="mt-0.5 text-slate-600">
                    {quizBlockersCount === 0
                      ? 'Không có vướng mắc về lượt thi bài kiểm tra.'
                      : `${quizBlockersCount} sinh viên chưa hoàn tất bài kiểm tra bắt buộc.`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
                {assignmentBlockersCount === 0 ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="text-xs">
                  <p className="font-bold text-slate-900">Bài tập &amp; Công bố điểm</p>
                  <p className="mt-0.5 text-slate-600">
                    {assignmentBlockersCount === 0
                      ? '100% bài tập đã chấm và công bố điểm.'
                      : `${assignmentBlockersCount} mục bài tập chưa chấm hoặc chưa công bố.`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
                {preview.canClose || preview.alreadyClosed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div className="text-xs">
                  <p className="font-bold text-slate-900">Trạng thái chốt lớp</p>
                  <p className="mt-0.5 text-slate-600">
                    {preview.alreadyClosed
                      ? 'Lớp đã đóng — Chỉ xem và xuất báo cáo.'
                      : preview.canClose
                        ? 'Sẵn sàng chốt sổ và đóng lớp.'
                        : 'Cần xử lý hết các hạng mục tồn đọng trước khi đóng.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Blocker Table */}
            {preview.blockers.length > 0 ? (
              <div className="mt-4 overflow-hidden rounded-lg border border-red-200">
                <div className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-900">
                  Danh sách Hạng mục Chặn Đóng lớp ({preview.blockers.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-red-100 text-xs">
                    <thead className="bg-red-50/60 text-left font-semibold uppercase tracking-wider text-red-800">
                      <tr>
                        <th className="px-4 py-2.5">MSSV</th>
                        <th className="px-4 py-2.5">Họ tên</th>
                        <th className="px-4 py-2.5">Hạng mục</th>
                        <th className="px-4 py-2.5">Lý do</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-100 bg-white">
                      {preview.blockers.map((blocker, idx) => (
                        <tr key={`${blocker.studentId}-${blocker.itemId}-${idx}`}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-brand-700">
                            {blocker.studentCode}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {blocker.fullName}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                              {blocker.itemType === 'QUIZ' ? 'Trắc nghiệm' : 'Bài tập'}
                            </span>
                            <span className="text-slate-800">{blocker.itemTitle}</span>
                          </td>
                          <td className="px-4 py-2.5 text-red-700">{blocker.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </section>

          {/* Gradebook Preview Table (Print-Ready) */}
          <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-sm print:border-slate-300 print:shadow-none">
            <div className="border-b border-slate-200 p-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Bảng điểm Tổng hợp Lớp {preview.classInfo.code} — {preview.classInfo.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Môn học: {preview.classInfo.courseTitle} · Giảng viên:{' '}
                    {preview.classInfo.lecturerName} · Học kỳ: {preview.classInfo.termCode}
                  </p>
                </div>
                <StatusBadge
                  tone={preview.alreadyClosed ? 'neutral' : 'brand'}
                  label={`${preview.rows.length} sinh viên`}
                />
              </div>

              <p className="mt-2 rounded-xl border border-sun-300 bg-sun-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                {preview.disclaimer ||
                  'Điểm trung bình tạm tính trên hệ thống học trực tuyến không phải điểm học phần chính thức.'}
              </p>
            </div>

            {preview.rows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Lớp chưa có sinh viên ghi danh"
                  description="Vui lòng ghi danh sinh viên trong mục Quản lý lớp học phần để hiển thị bảng điểm."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-brand-50/50 text-left font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-4 py-3">MSSV</th>
                      <th className="px-4 py-3">Họ tên</th>
                      <th className="px-4 py-3 text-right">Video (%)</th>
                      {preview.columns.map((col) => (
                        <th key={col.id} className="px-4 py-3 text-right">
                          <span className="block text-[10px] font-normal text-slate-400">
                            {col.type === 'QUIZ' ? 'Trắc nghiệm' : 'Bài tập'}
                          </span>
                          <span>{col.title}</span>
                        </th>
                      ))}
                      <th className="px-4 py-3 text-right text-brand-800">TB tạm tính</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {preview.rows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-brand-50/30">
                        <td className="px-4 py-3 font-mono font-semibold text-brand-700">
                          {row.studentCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{row.fullName}</p>
                          <p className="text-[11px] text-slate-500 print:hidden">{row.email}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700">
                          {Math.round(row.videoPercent)}%
                        </td>
                        {preview.columns.map((col) => {
                          const val = row.scores[col.id];
                          return (
                            <td key={col.id} className="px-4 py-3 text-right font-mono">
                              {val === 'Vắng' ? (
                                <span className="rounded bg-red-50 px-1.5 py-0.5 font-sans font-semibold text-red-700">
                                  Vắng
                                </span>
                              ) : typeof val === 'number' ? (
                                <span className="font-semibold text-slate-900">
                                  {val.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-right font-mono font-bold text-brand-700">
                          {row.provisionalAverage !== null
                            ? row.provisionalAverage.toFixed(2)
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* Irreversible Confirm Dialog for Đóng lớp */}
      {confirmOpen && preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận đóng lớp học phần"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Xác nhận Đóng lớp học phần?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Bạn sắp đóng vĩnh viễn lớp{' '}
                  <strong>
                    {preview.classInfo.code} — {preview.classInfo.name}
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <strong>Cảnh báo không thể hoàn tác:</strong> Sau khi đóng lớp, toàn bộ dữ
              liệu điểm số, bài nộp, lượt làm bài kiểm tra và danh sách ghi danh sẽ chuyển sang chế độ{' '}
              <strong>Chỉ xem</strong> và không thể mở lại. Hành động này sẽ được ghi nhận vào Nhật ký hệ thống.
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={closing}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={closing}
                onClick={() => void handleConfirmClose()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {closing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>Xác nhận Đóng lớp</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
