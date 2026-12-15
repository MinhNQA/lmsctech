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
  Search,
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
  const [yearsList, setYearsList] = useState<number[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');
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
      const [list, fetchedYears] = await Promise.all([
        provider.classes.list(
          currentUser.role === UserRole.LECTURER ? { scope: 'teaching' } : undefined,
        ),
        provider.classes.listYears().catch(() => [] as number[]),
      ]);
      setClasses(list);
      setYearsList(fetchedYears);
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

  const availableYears = useMemo(() => {
    const merged = new Set<number>([
      ...yearsList,
      ...classes.map((c) => c.year).filter((y) => Number.isFinite(y)),
    ]);
    return Array.from(merged).sort((a, b) => b - a);
  }, [classes, yearsList]);

  const filteredClasses = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return classes.filter((cls) => {
      if (yearFilter && cls.year !== Number(yearFilter)) {
        return false;
      }
      if (statusFilter && cls.status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack =
          `${cls.code} ${cls.name} ${cls.courseTitle} ${cls.lecturerName} ${cls.year}`.toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [classes, searchFilter, statusFilter, yearFilter]);

  useEffect(() => {
    if (loadingClasses) {
      return;
    }
    if (filteredClasses.length === 0) {
      setSelectedClassId('');
      setPreview(null);
      return;
    }
    setSelectedClassId((prev) => {
      if (prev && filteredClasses.some((c) => c.id === prev)) {
        return prev;
      }
      const readyDemo = filteredClasses.find((c) => c.id === 'cls-db201-ready');
      return readyDemo?.id ?? filteredClasses[0].id;
    });
  }, [filteredClasses, loadingClasses]);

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
        `bao-cao-hoan-thanh-${preview.classInfo.code}.xlsx`,
      );
      toast.success('Đã xuất và tải xuống báo cáo hoàn thành (.xlsx).');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xuất báo cáo hoàn thành Excel.',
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
          <strong>Giảng viên (chế độ xem trước)</strong> mới có quyền truy cập màn hình Đóng lớp &amp; Báo cáo hoàn thành.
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
              Kiểm tra Điều kiện Hoàn thành &amp; Đóng lớp
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              {preview?.classInfo
                ? `${preview.classInfo.code} — ${preview.classInfo.name}`
                : 'Chọn lớp học phần để kiểm tra điều kiện đóng lớp'}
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3.5 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>Xuất báo cáo hoàn thành (.xlsx)</span>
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
                      `Không thể đóng lớp do vẫn còn ${preview.blockers.length} mục bài kiểm tra chưa hoàn tất.`,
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

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="closure-class-search"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Tìm tên / mã lớp
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="closure-class-search"
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Mã lớp, tên lớp..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="closure-year-filter"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Năm học
            </label>
            <select
              id="closure-year-filter"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả năm học</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  Năm {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="closure-status-filter"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Trạng thái
            </label>
            <select
              id="closure-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value={ClassStatus.OPEN}>Đang mở</option>
              <option value={ClassStatus.CLOSED}>Đã đóng</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="closure-class-select"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Chọn lớp học phần ({filteredClasses.length})
            </label>
            <select
              id="closure-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              {filteredClasses.length === 0 ? (
                <option value="">Không có lớp học phần phù hợp</option>
              ) : (
                filteredClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    [{cls.code}] {cls.name} (Năm {cls.year}) —{' '}
                    {cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {preview?.classInfo ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                <span className="text-slate-500">Giảng viên: </span>
                <strong className="text-slate-800">{preview.classInfo.lecturerName}</strong>
              </span>
              <span>
                <span className="text-slate-500">Học kỳ / Năm học: </span>
                <strong className="font-mono text-slate-800">
                  {preview.classInfo.termCode} · Năm {preview.classInfo.year}
                </strong>
              </span>
            </div>
            <span className="font-mono font-semibold text-brand-800">
              Sĩ số: {preview.classInfo.enrolledCount} SV
            </span>
          </div>
        ) : null}

        {isLecturerPreview ? (
          <div className="mt-3 rounded-xl border border-brand-200 bg-sun-50 px-4 py-2.5 text-xs text-slate-800">
            <strong>Chế độ xem trước (Giảng viên):</strong> Bạn có thể kiểm tra điều kiện đóng lớp,
            xuất báo cáo hoàn thành Excel hoặc in PDF. Chỉ tài khoản <strong>Giáo vụ</strong> hoặc{' '}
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
      ) : !loadingClasses && filteredClasses.length === 0 ? (
        <EmptyState
          title="Không tìm thấy lớp học phần phù hợp"
          description="Thử thay đổi bộ lọc năm học, trạng thái hoặc từ khóa tìm kiếm."
          icon={<Search className="h-6 w-6" />}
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
                  Mọi hoạt động thi trắc nghiệm, cập nhật tiến độ và ghi danh đã bị khóa vĩnh viễn.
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
                      : `Còn ${preview.blockers.length} mục bài kiểm tra chưa hoàn tất`
                }
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
                {preview.blockers.length === 0 ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="text-xs">
                  <p className="font-bold text-slate-900">Bài kiểm tra trắc nghiệm</p>
                  <p className="mt-0.5 text-slate-600">
                    {preview.blockers.length === 0
                      ? 'Tất cả sinh viên đã hoàn thành bài kiểm tra đang mở'
                      : `${preview.blockers.length} mục bài kiểm tra chưa hoàn tất`}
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
                        : 'Cần hoàn tất trắc nghiệm trước khi đóng lớp'}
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
                              Trắc nghiệm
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

          {/* Completion Summary Table (Print-Ready) */}
          <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-sm print:border-slate-300 print:shadow-none">
            <div className="border-b border-slate-200 p-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Báo cáo Hoàn thành Lớp {preview.classInfo.code} — {preview.classInfo.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Môn học: {preview.classInfo.courseTitle} · Giảng viên:{' '}
                    {preview.classInfo.lecturerName} · Học kỳ: {preview.classInfo.termCode} · Năm{' '}
                    {preview.classInfo.year}
                  </p>
                </div>
                <StatusBadge
                  tone={preview.alreadyClosed ? 'neutral' : 'brand'}
                  label={`${preview.rows.length} sinh viên`}
                />
              </div>

              <p className="mt-2 rounded-xl border border-sun-300 bg-sun-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                {preview.note ||
                  'Kết quả hoàn thành được tổng hợp từ tiến độ xem video bài giảng và tỷ lệ bài kiểm tra trắc nghiệm đạt (>50%).'}
              </p>
            </div>

            {preview.rows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Lớp chưa có sinh viên ghi danh"
                  description="Vui lòng ghi danh sinh viên trong mục Quản lý lớp học phần để hiển thị báo cáo hoàn thành."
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
                      <th className="px-4 py-3 text-right">Trắc nghiệm đạt</th>
                      <th className="px-4 py-3 text-right">Hoàn thành (%)</th>
                      {preview.columns.map((col) => (
                        <th key={col.id} className="px-4 py-3 text-right">
                          <span className="block text-[10px] font-normal text-slate-400">
                            Trắc nghiệm
                          </span>
                          <span>{col.title}</span>
                        </th>
                      ))}
                      <th className="px-4 py-3 text-right text-brand-800">Kết quả lớp</th>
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
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700">
                          {row.passedQuizzes}/{row.totalQuizzes}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-brand-800">
                          {Math.round(row.completionPercent)}%
                        </td>
                        {preview.columns.map((col) => {
                          const cell = row.quizResults[col.id];
                          if (!cell || cell.status === 'Chưa làm') {
                            return (
                              <td key={col.id} className="px-4 py-3 text-right">
                                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                                  Chưa làm
                                </span>
                              </td>
                            );
                          }
                          const formattedScore =
                            cell.score !== null ? cell.score.toFixed(1) : '—';
                          if (cell.status === 'Đạt' || cell.passed) {
                            return (
                              <td key={col.id} className="px-4 py-3 text-right">
                                <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                                  Đạt ({formattedScore})
                                </span>
                              </td>
                            );
                          }
                          return (
                            <td key={col.id} className="px-4 py-3 text-right">
                              <span className="inline-flex items-center rounded-full border border-sun-200 bg-sun-50 px-2 py-0.5 font-semibold text-sun-800">
                                Chưa đạt ({formattedScore})
                              </span>
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-right">
                          <StatusBadge
                            tone={row.isCompleted ? 'success' : 'sun'}
                            withDot
                            label={row.isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành'}
                          />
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
              liệu hoàn thành học tập, lượt làm bài kiểm tra và danh sách ghi danh sẽ chuyển sang chế độ{' '}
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
