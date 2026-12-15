'use client';

import {
  ClassMonitorResponseDto,
  ClassStatus,
  ClassWithDetailsDto,
  LecturerStudentProgressDetailDto,
  ScoreDistributionBucketDto,
  SubmissionStatus,
  UserRole,
} from '@lms/shared';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Eye,
  FileText,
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
type SortField = 'fullName' | 'studentCode' | 'overallVideoPercent' | 'provisionalAverage' | 'pendingCount';

const DEFAULT_DISTRIBUTION_BUCKETS: readonly { label: string; min: number; max: number }[] = [
  { label: '0–4', min: 0, max: 4 },
  { label: '4–5.5', min: 4, max: 5.5 },
  { label: '5.5–7', min: 5.5, max: 7 },
  { label: '7–8.5', min: 7, max: 8.5 },
  { label: '8.5–10', min: 8.5, max: 10 },
];

function isStudentCompleted(student: LecturerStudentProgressDetailDto): boolean {
  const allChaptersUnlocked =
    student.totalChapters === 0 ||
    student.chaptersUnlocked >= student.totalChapters;
  const allQuizzesDone = student.quizScores.every((q) => q.bestScore !== null);
  const allAssignmentsDone = student.assignmentScores.every(
    (a) => !a.isAbsent && a.status !== SubmissionStatus.CHUA_NOP,
  );
  return (
    student.pendingCount === 0 &&
    allChaptersUnlocked &&
    allQuizzesDone &&
    allAssignmentsDone
  );
}

export default function LecturerProgressPage() {
  const { provider, currentUser } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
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

  const distributionBuckets: ScoreDistributionBucketDto[] = useMemo(() => {
    if (monitor?.scoreDistribution && monitor.scoreDistribution.length > 0) {
      return monitor.scoreDistribution;
    }
    return DEFAULT_DISTRIBUTION_BUCKETS.map((b) => ({ ...b, count: 0 }));
  }, [monitor?.scoreDistribution]);

  const maxBucketCount = useMemo(
    () => Math.max(1, ...distributionBuckets.map((b) => b.count)),
    [distributionBuckets],
  );

  const filteredStudents = useMemo(() => {
    const list = monitor?.students ?? [];
    const q = search.trim().toLowerCase();
    const filtered = list.filter((student) => {
      const completed = isStudentCompleted(student);
      if (filterMode === 'HAS_PENDING' && completed) {
        return false;
      }
      if (filterMode === 'LOW_VIDEO' && student.overallVideoPercent >= 80) {
        return false;
      }
      if (filterMode === 'COMPLETED' && !completed) {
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
        case 'pendingCount':
          cmp =
            Number(isStudentCompleted(a)) - Number(isStudentCompleted(b)) ||
            a.pendingCount - b.pendingCount;
          break;
        case 'provisionalAverage': {
          const sa = a.provisionalAverage ?? -1;
          const sb = b.provisionalAverage ?? -1;
          cmp = sa - sb;
          break;
        }
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [filterMode, monitor?.students, search, sortAsc, sortField]);

  const incompleteStudentCount = useMemo(
    () => (monitor?.students ?? []).filter((s) => !isStudentCompleted(s)).length,
    [monitor?.students],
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
      {/* Header & Class Selector */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Giám sát Tiến độ &amp; Phổ điểm Lớp học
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

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="lecturer-progress-class-select"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Chọn lớp học phần
            </label>
            <select
              id="lecturer-progress-class-select"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              {classes.length === 0 ? (
                <option value="">Không có lớp học phần nào</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    [{cls.code}] {cls.name} ({cls.enrolledCount} SV ·{' '}
                    {cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'})
                  </option>
                ))
              )}
            </select>
          </div>

          {monitor?.classInfo ? (
            <div className="flex flex-col justify-end rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Khóa học:</span>
                <span className="truncate font-semibold text-slate-800">
                  {monitor.classInfo.courseTitle}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-slate-500">Trạng thái lớp:</span>
                <StatusBadge
                  tone={monitor.classInfo.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
                  withDot
                  label={monitor.classInfo.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {!loadingClasses && classes.length === 0 ? (
        <EmptyState
          title="Chưa có lớp học phần được phân công"
          description="Nạp dữ liệu mẫu hoặc liên hệ Giáo vụ để được gán lớp giảng dạy."
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : monitor ? (
        <>
          {/* KPI Cards */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Sĩ số lớp</span>
                <Users className="h-4 w-4 text-brand-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {monitor.totalStudents}
              </p>
              <p className="mt-1 text-xs text-slate-500">Sinh viên đã ghi danh</p>
            </div>

            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Video trung bình cả lớp</span>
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

            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Điểm TB tạm tính của lớp</span>
                <Award className="h-4 w-4 text-brand-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-brand-700">
                {monitor.averageProvisionalScore !== null
                  ? monitor.averageProvisionalScore.toFixed(2)
                  : 'Chưa có'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Tính trên điểm đã công bố</p>
            </div>

            <div className="rounded-2xl border border-sun-200 bg-sun-50/70 p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-sun-800">SV chưa hoàn thành</span>
                <AlertCircle className="h-4 w-4 text-sun-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-sun-800">
                {incompleteStudentCount}
              </p>
              <p className="mt-1 text-xs text-sun-700">
                Sinh viên chưa hoàn thành video, bài kiểm tra hoặc bài tập
              </p>
            </div>
          </section>

          {/* Responsive CSS Score Distribution Chart */}
          <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-brand-600" />
                  <span>Biểu đồ Phổ điểm tạm tính (5 khoảng điểm)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Phân bố sinh viên theo thang điểm tạm tính: 0–4, 4–5.5, 5.5–7, 7–8.5, 8.5–10
                </p>
              </div>
              <StatusBadge tone="brand" label="Thang điểm 10" />
            </div>

            <div className="mt-6 grid grid-cols-5 items-end gap-3 sm:gap-6">
              {distributionBuckets.map((bucket) => {
                const heightPercent = Math.round((bucket.count / maxBucketCount) * 100);
                const totalWithScore = distributionBuckets.reduce((sum, b) => sum + b.count, 0);
                const share =
                  totalWithScore > 0 ? Math.round((bucket.count / totalWithScore) * 100) : 0;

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
                        title={`Khoảng ${bucket.label}: ${bucket.count} sinh viên`}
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
                    Nhấp vào từng sinh viên để xem chi tiết điểm từng bài kiểm tra và bài tập tự luận.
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
                    <option value="provisionalAverage">Sắp xếp: Điểm TB</option>
                    <option value="pendingCount">Sắp xếp: Trạng thái</option>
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
                      <th className="px-4 py-3">Mở khóa bài kiểm tra</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">TB tạm tính</th>
                      <th className="px-4 py-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredStudents.map((student) => {
                      const completed = isStudentCompleted(student);
                      return (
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
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {student.chaptersUnlocked}/{student.totalChapters} chương
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={completed ? 'success' : 'sun'}
                            withDot
                            label={completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {student.provisionalAverage !== null
                            ? student.provisionalAverage.toFixed(2)
                            : '—'}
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
                      );
                    })}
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
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                  <p className="text-xs text-slate-500">Video đã xem</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {Math.round(selectedStudent.overallVideoPercent)}%
                  </p>
                </div>
                <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                  <p className="text-xs text-slate-500">Chương mở khóa</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedStudent.chaptersUnlocked}/{selectedStudent.totalChapters}
                  </p>
                </div>
                <div className="rounded-xl border border-sun-200 bg-sun-50 p-3">
                  <p className="text-xs text-sun-800">TB tạm tính</p>
                  <p className="mt-1 text-lg font-bold text-sun-800">
                    {selectedStudent.provisionalAverage !== null
                      ? selectedStudent.provisionalAverage.toFixed(2)
                      : 'Chưa có'}
                  </p>
                </div>
              </div>

              {/* Quiz Breakdown */}
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <ClipboardCheck className="h-4 w-4 text-brand-600" />
                  <span>Điểm bài kiểm tra ({selectedStudent.quizScores.length})</span>
                </h4>
                {selectedStudent.quizScores.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có bài kiểm tra nào.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedStudent.quizScores.map((q) => (
                      <div
                        key={q.quizId}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium text-slate-800">{q.title}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {q.bestScore !== null ? q.bestScore.toFixed(2) : 'Chưa làm'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Assignment Breakdown */}
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <FileText className="h-4 w-4 text-brand-600" />
                  <span>Điểm Bài tập Tự luận ({selectedStudent.assignmentScores.length})</span>
                </h4>
                {selectedStudent.assignmentScores.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có bài tập tự luận nào.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedStudent.assignmentScores.map((a) => (
                      <div
                        key={a.assignmentId}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-slate-800">{a.title}</p>
                          <p className="text-[11px] text-slate-500">Trạng thái: {a.status}</p>
                        </div>
                        <div className="shrink-0">
                          {a.isPublished ? (
                            a.isAbsent ? (
                              <StatusBadge tone="danger" label="Vắng" />
                            ) : a.score !== null ? (
                              <span className="font-mono font-bold text-brand-700">
                                {a.score.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-500">Chưa chấm</span>
                            )
                          ) : (
                            <StatusBadge tone="neutral" label="Chưa công bố" />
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
