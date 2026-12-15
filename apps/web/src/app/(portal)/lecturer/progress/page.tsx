'use client';

import {
  ClassMonitorResponseDto,
  ClassStatus,
  ClassWithDetailsDto,
  CompletionDistributionBucketDto,
  LecturerStudentProgressDetailDto,
  UserRole,
} from '@lms/shared';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

type StudentFilterMode = 'ALL' | 'HAS_PENDING' | 'LOW_VIDEO' | 'COMPLETED';
type SortField =
  | 'studentCode'
  | 'fullName'
  | 'overallVideoPercent'
  | 'completionPercent'
  | 'isCompleted';

const DEFAULT_COMPLETION_BUCKETS: readonly {
  label: string;
  min: number;
  max: number;
}[] = [
  { label: '0–25%', min: 0, max: 25 },
  { label: '25–50%', min: 25, max: 50 },
  { label: '50–75%', min: 50, max: 75 },
  { label: '75–99%', min: 75, max: 99 },
  { label: '100%', min: 100, max: 100 },
];

export default function LecturerProgressPage() {
  const { provider, currentUser } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClassStatus>('ALL');
  const [classSearch, setClassSearch] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [monitor, setMonitor] = useState<ClassMonitorResponseDto | null>(null);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingMonitor, setLoadingMonitor] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<StudentFilterMode>('ALL');
  const [sortField, setSortField] = useState<SortField>('studentCode');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedStudent, setSelectedStudent] =
    useState<LecturerStudentProgressDetailDto | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ACADEMIC_STAFF ||
    currentUser?.role === UserRole.ADMIN;

  const fetchClasses = useCallback(async () => {
    if (!canAccess || !currentUser) {
      setLoadingClasses(false);
      return;
    }
    setLoadingClasses(true);
    setErrorMsg(null);
    try {
      const [list, yearList] = await Promise.all([
        provider.classes.list(
          currentUser.role === UserRole.LECTURER
            ? { scope: 'teaching' }
            : undefined,
        ),
        provider.classes.listYears().catch(() => []),
      ]);
      setClasses(list);
      const mergedYears = Array.from(
        new Set([...yearList, ...list.map((c) => c.year).filter(Boolean)]),
      ).sort((a, b) => b - a);
      setYears(mergedYears);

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
        return list[0]?.id ?? '';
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

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return classes.filter((cls) => {
      if (yearFilter !== 'ALL' && cls.year !== Number(yearFilter)) {
        return false;
      }
      if (statusFilter !== 'ALL' && cls.status !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        cls.code.toLowerCase().includes(q) ||
        cls.name.toLowerCase().includes(q) ||
        cls.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [classSearch, classes, statusFilter, yearFilter]);

  useEffect(() => {
    if (loadingClasses) return;
    if (filteredClasses.length === 0) {
      setSelectedClassId('');
      setMonitor(null);
      return;
    }
    if (!filteredClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(filteredClasses[0].id);
    }
  }, [filteredClasses, loadingClasses, selectedClassId]);

  const fetchMonitor = useCallback(
    async (classId: string) => {
      if (!canAccess || !classId) {
        setMonitor(null);
        return;
      }
      setLoadingMonitor(true);
      setErrorMsg(null);
      try {
        const data = await provider.analytics.getClassMonitor(classId);
        setMonitor(data);
      } catch (error) {
        setMonitor(null);
        setErrorMsg(
          error instanceof ClientApiError
            ? error.message
            : 'Không thể tải dữ liệu giám sát tiến độ lớp.',
        );
      } finally {
        setLoadingMonitor(false);
      }
    },
    [canAccess, provider.analytics],
  );

  useEffect(() => {
    void fetchClasses();
  }, [fetchClasses]);

  useEffect(() => {
    if (selectedClassId) {
      void fetchMonitor(selectedClassId);
    }
  }, [fetchMonitor, selectedClassId]);

  const distributionBuckets: CompletionDistributionBucketDto[] = useMemo(() => {
    if (
      monitor?.completionDistribution &&
      monitor.completionDistribution.length > 0
    ) {
      return monitor.completionDistribution;
    }
    return DEFAULT_COMPLETION_BUCKETS.map((b) => ({ ...b, count: 0 }));
  }, [monitor?.completionDistribution]);

  const maxBucketCount = useMemo(
    () => Math.max(1, ...distributionBuckets.map((b) => b.count)),
    [distributionBuckets],
  );

  const filteredStudents = useMemo(() => {
    const list = monitor?.students ?? [];
    const q = search.trim().toLowerCase();
    const filtered = list.filter((student) => {
      if (filterMode === 'HAS_PENDING' && student.isCompleted) {
        return false;
      }
      if (filterMode === 'LOW_VIDEO' && student.overallVideoPercent >= 80) {
        return false;
      }
      if (filterMode === 'COMPLETED' && !student.isCompleted) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        student.studentCode.toLowerCase().includes(q) ||
        student.fullName.toLowerCase().includes(q) ||
        student.email.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'fullName':
          cmp = a.fullName.localeCompare(b.fullName, 'vi');
          break;
        case 'studentCode':
          cmp = a.studentCode.localeCompare(b.studentCode, 'vi');
          break;
        case 'overallVideoPercent':
          cmp = a.overallVideoPercent - b.overallVideoPercent;
          break;
        case 'completionPercent':
          cmp = a.completionPercent - b.completionPercent;
          break;
        case 'isCompleted':
          cmp =
            Number(a.isCompleted) - Number(b.isCompleted) ||
            a.completionPercent - b.completionPercent;
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [filterMode, monitor?.students, search, sortAsc, sortField]);

  if (currentUser && !canAccess) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ <strong>Giảng viên</strong>, <strong>Giáo vụ</strong> hoặc{' '}
          <strong>Quản trị viên</strong> mới được phép truy cập trang Giám sát tiến độ lớp học.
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
      {/* Header & Class Selector with Year/Status Filter */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Giám sát Tiến độ &amp; Tỷ lệ Hoàn thành Lớp học
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              {monitor?.classInfo
                ? `${monitor.classInfo.code} — ${monitor.classInfo.name}`
                : 'Chọn lớp học phần để theo dõi'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedClassId ? (
              <Link
                href={`/academic/classes/closure?classId=${encodeURIComponent(selectedClassId)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sun-300 bg-sun-50 px-3 py-2 text-xs font-semibold text-sun-800 hover:bg-sun-100"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Xem trước Đóng lớp</span>
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => selectedClassId && void fetchMonitor(selectedClassId)}
              disabled={!selectedClassId || loadingMonitor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingClasses || loadingMonitor ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* Filters + Class Selector */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-2">
            <label
              htmlFor="lecturer-progress-year-filter"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Năm học
            </label>
            <select
              id="lecturer-progress-year-filter"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="ALL">Tất cả năm</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  Năm {y}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="lecturer-progress-status-filter"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Trạng thái lớp
            </label>
            <select
              id="lecturer-progress-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ClassStatus)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="ALL">Tất cả</option>
              <option value={ClassStatus.OPEN}>Đang mở</option>
              <option value={ClassStatus.CLOSED}>Đã đóng</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="lecturer-progress-class-search"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Tìm nhanh lớp học phần
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="lecturer-progress-class-search"
                type="text"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Tên hoặc mã lớp..."
                className="w-full rounded-xl border border-brand-200 bg-brand-50/30 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <label
              htmlFor="lecturer-progress-class-select"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Chọn lớp học phần ({filteredClasses.length})
            </label>
            <select
              id="lecturer-progress-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              {filteredClasses.length === 0 ? (
                <option value="">Không có lớp học phần phù hợp</option>
              ) : (
                filteredClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    [{cls.code}] {cls.name} · {cls.year} ({cls.enrolledCount} SV ·{' '}
                    {cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {monitor?.classInfo ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-500">
                Khóa học:{' '}
                <strong className="text-slate-800">{monitor.classInfo.courseTitle}</strong>
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500">
                Năm học:{' '}
                <strong className="text-slate-800">{monitor.classInfo.year}</strong>
              </span>
            </div>
            <StatusBadge
              tone={monitor.classInfo.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
              withDot
              label={monitor.classInfo.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
            />
          </div>
        ) : null}
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {!loadingClasses && classes.length === 0 ? (
        <EmptyState
          title="Chưa có lớp học phần được phân công"
          description="Nạp dữ liệu mẫu hoặc liên hệ Giáo vụ để được gán lớp giảng dạy."
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : !loadingClasses && filteredClasses.length === 0 ? (
        <EmptyState
          title="Không có lớp học phần phù hợp bộ lọc"
          description="Thử thay đổi năm học, trạng thái lớp hoặc từ khóa tìm kiếm."
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : monitor ? (
        <>
          {/* KPI Cards */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Tổng sinh viên</span>
                <Users className="h-4 w-4 text-brand-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {monitor.totalStudents}
              </p>
              <p className="mt-1 text-xs text-slate-500">Sinh viên đã ghi danh</p>
            </div>

            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Tiến độ Video TB (%)</span>
                <TrendingUp className="h-4 w-4 text-brand-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {Math.round(monitor.averageVideoPercent)}%
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-600"
                  style={{
                    width: `${Math.min(100, Math.max(0, monitor.averageVideoPercent))}%`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-brand-800">Tỷ lệ hoàn thành TB (%)</span>
                <CheckCircle2 className="h-4 w-4 text-brand-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-brand-700">
                {Math.round(monitor.averageCompletionPercent)}%
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-600"
                  style={{
                    width: `${Math.min(100, Math.max(0, monitor.averageCompletionPercent))}%`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-sun-200 bg-sun-50/70 p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-sun-800">SV chưa hoàn thành</span>
                <AlertCircle className="h-4 w-4 text-sun-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-sun-800">
                {monitor.incompleteStudentCount}
              </p>
              <p className="mt-1 text-xs text-sun-700">
                Đã hoàn thành: {monitor.completedStudentCount}/{monitor.totalStudents} sinh viên
              </p>
            </div>
          </section>

          {/* Responsive CSS Completion Distribution Chart */}
          <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-brand-600" />
                  <span>Biểu đồ Phân bố Tỷ lệ Hoàn thành</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Phân bố sinh viên theo tỷ lệ hoàn thành khóa học (video bài giảng &amp; bài kiểm tra trắc nghiệm &gt; 50%)
                </p>
              </div>
              <StatusBadge tone="brand" label="5 mức hoàn thành" />
            </div>

            <div className="mt-6 grid grid-cols-5 items-end gap-3 sm:gap-6">
              {distributionBuckets.map((bucket) => {
                const heightPercent = Math.round((bucket.count / maxBucketCount) * 100);
                const totalStudentsInChart = distributionBuckets.reduce(
                  (sum, b) => sum + b.count,
                  0,
                );
                const share =
                  totalStudentsInChart > 0
                    ? Math.round((bucket.count / totalStudentsInChart) * 100)
                    : 0;

                return (
                  <div key={bucket.label} className="flex flex-col items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {bucket.count}{' '}
                      <span className="hidden font-normal text-slate-400 sm:inline">
                        ({share}%)
                      </span>
                    </span>
                    <div className="flex h-36 w-full max-w-[72px] items-end rounded-xl bg-brand-50 p-1">
                      <div
                        className="w-full rounded-lg bg-gradient-to-t from-brand-700 to-brand-400 transition-all duration-300"
                        style={{
                          height: `${bucket.count > 0 ? Math.max(12, heightPercent) : 0}%`,
                        }}
                        title={`Mức ${bucket.label}: ${bucket.count} sinh viên`}
                      />
                    </div>
                    <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-xs font-semibold text-brand-800">
                      {bucket.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Student Progress Table with Search, Filter, Sort */}
          <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
            <div className="border-b border-brand-100 p-5">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Bảng theo dõi Sinh viên ({filteredStudents.length}/{monitor.totalStudents})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Nhấp vào từng sinh viên để xem chi tiết tiến độ video và kết quả bài kiểm tra trắc nghiệm.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortField}
                    onChange={(e) => setSortField(e.target.value as SortField)}
                    className="rounded-xl border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-brand-600 focus:outline-none"
                  >
                    <option value="studentCode">Sắp xếp: Mã SV</option>
                    <option value="fullName">Sắp xếp: Họ tên</option>
                    <option value="overallVideoPercent">Sắp xếp: % Video</option>
                    <option value="completionPercent">Sắp xếp: % Hoàn thành</option>
                    <option value="isCompleted">Sắp xếp: Trạng thái</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSortAsc((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                    <span>{sortAsc ? 'Tăng dần' : 'Giảm dần'}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm theo MSSV, họ tên hoặc email..."
                    className="w-full rounded-xl border border-brand-200 bg-brand-50/30 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  value={filterMode}
                  onChange={(e) => setFilterMode(e.target.value as StudentFilterMode)}
                  className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                >
                  <option value="ALL">Tất cả sinh viên</option>
                  <option value="HAS_PENDING">Chưa hoàn thành</option>
                  <option value="LOW_VIDEO">Tiến độ Video &lt; 80%</option>
                  <option value="COMPLETED">Đã hoàn thành</option>
                </select>
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Không tìm thấy sinh viên phù hợp"
                  description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-brand-100 text-sm">
                  <thead className="bg-brand-50/50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">MSSV</th>
                      <th className="px-4 py-3">Họ và tên</th>
                      <th className="px-4 py-3">Video (%)</th>
                      <th className="px-4 py-3">Trắc nghiệm đạt</th>
                      <th className="px-4 py-3">Hoàn thành (%)</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredStudents.map((student) => (
                      <tr
                        key={student.studentId}
                        onClick={() => setSelectedStudent(student)}
                        className="cursor-pointer transition hover:bg-brand-50/40"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-700">
                          {student.studentCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{student.fullName}</p>
                          <p className="text-xs text-slate-500">{student.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-brand-100">
                              <div
                                className={`h-full rounded-full ${
                                  student.overallVideoPercent >= 80
                                    ? 'bg-brand-600'
                                    : 'bg-sun-400'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, student.overallVideoPercent))}%`,
                                }}
                              />
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              {Math.round(student.overallVideoPercent)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {student.passedQuizzes}/{student.totalQuizzes}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-brand-700">
                          {Math.round(student.completionPercent)}%
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={student.isCompleted ? 'success' : 'sun'}
                            withDot
                            label={student.isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStudent(student);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-brand-200 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Xem</span>
                          </button>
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

      {/* Student Detail Modal */}
      {selectedStudent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết tiến độ sinh viên"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-brand-100 px-6 py-4">
              <div>
                <span className="font-mono text-xs font-semibold text-brand-700">
                  {selectedStudent.studentCode}
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedStudent.fullName}
                </h3>
                <p className="text-xs text-slate-500">{selectedStudent.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                  <p className="text-xs text-slate-500">Video đã xem</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {Math.round(selectedStudent.overallVideoPercent)}%
                  </p>
                </div>
                <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3">
                  <p className="text-xs text-brand-800">Hoàn thành</p>
                  <p className="mt-1 text-lg font-bold text-brand-700">
                    {Math.round(selectedStudent.completionPercent)}%
                  </p>
                </div>
                <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                  <p className="text-xs text-slate-500">Trắc nghiệm đạt</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedStudent.passedQuizzes}/{selectedStudent.totalQuizzes}
                  </p>
                </div>
                <div className="rounded-xl border border-sun-200 bg-sun-50/60 p-3">
                  <p className="text-xs text-slate-600">Trạng thái</p>
                  <div className="mt-1.5">
                    <StatusBadge
                      tone={selectedStudent.isCompleted ? 'success' : 'sun'}
                      withDot
                      label={
                        selectedStudent.isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành'
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Quiz Breakdown */}
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <ClipboardCheck className="h-4 w-4 text-brand-600" />
                  <span>
                    Kết quả bài kiểm tra trắc nghiệm ({selectedStudent.quizScores.length})
                  </span>
                </h4>
                {selectedStudent.quizScores.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có bài kiểm tra nào.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedStudent.quizScores.map((q) => (
                      <div
                        key={q.quizId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-800">{q.title}</span>
                          {q.isLockedForStudent ? (
                            <StatusBadge tone="danger" label="Đã bị khóa" />
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          {q.bestScore !== null ? (
                            <>
                              <span className="font-mono font-bold text-slate-900">
                                {q.bestScore.toFixed(2)}/10 (
                                {q.scorePercent !== null
                                  ? Math.round(q.scorePercent)
                                  : Math.round(q.bestScore * 10)}
                                %)
                              </span>
                              <StatusBadge
                                tone={q.passed ? 'success' : 'sun'}
                                label={
                                  q.passed ? 'Đã hoàn thành (> 50%)' : 'Chưa đạt'
                                }
                              />
                            </>
                          ) : (
                            <StatusBadge tone="neutral" label="Chưa làm" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-brand-100 px-6 py-3">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
