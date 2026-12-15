'use client';

import {
  ClassStatus,
  StudentCourseDashboardItemDto,
  StudentDashboardResponseDto,
  StudentPendingItemDto,
  UserRole,
  VIDEO_GATE_THRESHOLD_PERCENT,
} from '@lms/shared';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  Lock,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

function resolvePendingHref(
  course: StudentCourseDashboardItemDto,
  item: StudentPendingItemDto,
): { href: string; ctaLabel: string; gateLocked: boolean } {
  if (item.type === 'ASSIGNMENT') {
    return {
      href: `/student/classes/${course.classId}/assignments/${item.id}`,
      ctaLabel: 'Nộp bài tập',
      gateLocked: false,
    };
  }
  const chapter = item.chapterId
    ? course.chapters.find((c) => c.chapterId === item.chapterId)
    : undefined;
  const isLocked = Boolean(
    chapter && !chapter.quizUnlocked && !chapter.bypassedNoVideo && chapter.videoCount > 0,
  );
  if (isLocked) {
    return {
      href: `/student/classes/${course.classId}/learn`,
      ctaLabel: 'Xem video mở khóa',
      gateLocked: true,
    };
  }
  return {
    href: `/student/classes/${course.classId}/quizzes/${item.id}/attempt`,
    ctaLabel: 'Làm bài kiểm tra',
    gateLocked: false,
  };
}

export default function StudentProgressPage() {
  const router = useRouter();
  const toast = useToast();
  const { provider, currentUser } = useDataProvider();

  const [dashboard, setDashboard] = useState<StudentDashboardResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');

  const isStudent = currentUser?.role === UserRole.STUDENT;

  const fetchDashboard = useCallback(async () => {
    if (!isStudent) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.analytics.getStudentDashboard();
      setDashboard(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải dữ liệu tiến độ học tập cá nhân.',
      );
    } finally {
      setLoading(false);
    }
  }, [isStudent, provider.analytics]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const filteredCourses = useMemo(() => {
    const courses = dashboard?.courses ?? [];
    const q = search.trim().toLowerCase();
    return courses.filter((course) => {
      if (statusFilter && course.classStatus !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        course.classCode.toLowerCase().includes(q) ||
        course.className.toLowerCase().includes(q) ||
        course.courseTitle.toLowerCase().includes(q) ||
        course.lecturerName.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.courses, search, statusFilter]);

  if (currentUser && !isStudent) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Trang Tiến độ học tập cá nhân chỉ dành cho tài khoản{' '}
          <strong>Sinh viên</strong>. Giảng viên và cán bộ quản lý vui lòng sử dụng{' '}
          <strong>Tiến độ lớp học</strong>.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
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
      {/* Header */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Tiến độ học tập cá nhân
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Tổng quan học tập {dashboard?.fullName ? `— ${dashboard.fullName}` : ''}
              {dashboard?.studentCode ? (
                <span className="ml-2 rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-xs text-brand-800">
                  {dashboard.studentCode}
                </span>
              ) : null}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {dashboard?.disclaimer ||
                'Điểm trung bình tạm tính chỉ mang tính theo dõi tiến độ, không phải điểm học phần chính thức.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
            >
              <BookOpen className="h-3.5 w-3.5 text-brand-600" />
              <span>Lớp học của tôi</span>
            </Link>
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp học phần đã ghi danh</span>
            <BookOpen className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.totalClasses ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tổng số lớp đang theo dõi</p>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tiến độ xem video trung bình</span>
            <TrendingUp className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {Math.round(dashboard?.averageVideoPercent ?? 0)}%
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, dashboard?.averageVideoPercent ?? 0))}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-sun-200 bg-sun-50/70 p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-sun-800">Đầu việc đang chờ</span>
            <Clock className="h-4 w-4 text-sun-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-sun-800">
            {dashboard?.totalPendingItems ?? 0}
          </p>
          <p className="mt-1 text-xs text-sun-700">Bài kiểm tra hoặc bài tập chưa hoàn thành</p>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">TB tạm tính (tham khảo)</span>
            <Award className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-brand-700">
            {dashboard?.overallProvisionalAverage !== null &&
            dashboard?.overallProvisionalAverage !== undefined
              ? dashboard.overallProvisionalAverage.toFixed(2)
              : 'Chưa có'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Không phải điểm học phần chính thức</p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc theo mã lớp, tên lớp, tên khóa học hoặc giảng viên..."
              className="w-full rounded-xl border border-brand-200 bg-brand-50/30 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
            className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">Tất cả trạng thái lớp</option>
            <option value={ClassStatus.OPEN}>Đang mở</option>
            <option value={ClassStatus.CLOSED}>Đã đóng</option>
          </select>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {!loading && filteredCourses.length === 0 ? (
        <EmptyState
          title="Chưa có dữ liệu tiến độ lớp học"
          description="Bạn chưa ghi danh vào lớp học phần nào hoặc không có lớp khớp với bộ lọc hiện tại."
          icon={<GraduationCap className="h-6 w-6" />}
          action={
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <span>Xem danh sách lớp học</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {filteredCourses.map((course) => {
            const isClosed = course.classStatus === ClassStatus.CLOSED;
            return (
              <article
                key={course.classId}
                className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-[0_2px_10px_rgba(17,74,34,0.03)]"
              >
                {/* Course Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-brand-100 bg-brand-50/40 p-5 md:flex-row md:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {course.classCode}
                      </span>
                      <StatusBadge
                        tone={isClosed ? 'neutral' : 'success'}
                        withDot
                        label={isClosed ? 'Đã đóng (Chỉ xem)' : 'Đang mở'}
                      />
                      <span className="rounded-full border border-sun-200 bg-sun-100 px-2.5 py-0.5 text-[11px] font-medium text-sun-800">
                        TB tạm tính:{' '}
                        <strong>
                          {course.provisionalAverage !== null
                            ? course.provisionalAverage.toFixed(2)
                            : 'Chưa có'}
                        </strong>
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {course.className} — {course.courseTitle}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Giảng viên: <strong className="text-slate-700">{course.lecturerName}</strong>
                      {' · '}
                      Tiến độ video tổng thể:{' '}
                      <strong className="text-brand-700">
                        {Math.round(course.overallVideoPercent)}%
                      </strong>
                    </p>
                  </div>

                  <Link
                    href={`/student/classes/${course.classId}/learn`}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 md:self-auto"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>Vào học lớp này</span>
                  </Link>
                </div>

                {/* Course Body Grid */}
                <div className="grid gap-5 p-5 lg:grid-cols-3">
                  {/* Column 1: Chapters Video Progress & Quiz Gate */}
                  <div className="space-y-3">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <PlayCircle className="h-3.5 w-3.5 text-brand-600" />
                      <span>Chương &amp; Tiến độ mở khóa ({VIDEO_GATE_THRESHOLD_PERCENT}%)</span>
                    </h4>
                    {course.chapters.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có chương bài giảng.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {course.chapters.map((chapter) => {
                          const gateUnlocked =
                            chapter.quizUnlocked ||
                            chapter.bypassedNoVideo ||
                            chapter.videoCount === 0;
                          return (
                            <li
                              key={chapter.chapterId}
                              className="rounded-xl border border-brand-100 bg-brand-50/30 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-800">
                                  Chương {chapter.order}: {chapter.chapterTitle}
                                </p>
                                <span className="shrink-0 font-mono text-xs font-bold text-slate-700">
                                  {Math.round(chapter.percent)}%
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-brand-100">
                                <div
                                  className={`h-full rounded-full ${
                                    gateUnlocked ? 'bg-brand-600' : 'bg-sun-400'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, chapter.percent))}%`,
                                  }}
                                />
                              </div>
                              <div className="mt-2 flex items-center gap-1 text-[11px]">
                                {chapter.bypassedNoVideo || chapter.videoCount === 0 ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-brand-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Không yêu cầu video
                                  </span>
                                ) : chapter.quizUnlocked ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-brand-700">
                                    <Unlock className="h-3 w-3" />
                                    Đã mở khóa bài kiểm tra (&ge;{VIDEO_GATE_THRESHOLD_PERCENT}%)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-sun-800">
                                    <Lock className="h-3 w-3" />
                                    Chưa mở khóa (cần {VIDEO_GATE_THRESHOLD_PERCENT}% video)
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Column 2: Quizzes & Assignments Scores */}
                  <div className="space-y-4">
                    <div>
                      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                        <ClipboardCheck className="h-3.5 w-3.5 text-brand-600" />
                        <span>Điểm bài kiểm tra cao nhất</span>
                      </h4>
                      {course.quizzes.length === 0 ? (
                        <p className="text-xs text-slate-500">Chưa có bài kiểm tra được giao.</p>
                      ) : (
                        <ul className="space-y-2">
                          {course.quizzes.map((quiz) => (
                            <li
                              key={quiz.quizId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">
                                  {quiz.title}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Đã làm: {quiz.attemptsUsed} lượt
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`font-mono font-bold ${
                                    quiz.bestScore !== null
                                      ? 'text-brand-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {quiz.bestScore !== null ? quiz.bestScore.toFixed(2) : '—'}
                                </span>
                                <Link
                                  href={`/student/classes/${course.classId}/quizzes/${quiz.quizId}/results`}
                                  className="rounded-lg border border-brand-200 px-2 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-50"
                                >
                                  Chi tiết
                                </Link>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                        <FileText className="h-3.5 w-3.5 text-brand-600" />
                        <span>Điểm Bài tập Tự luận</span>
                      </h4>
                      {course.assignments.length === 0 ? (
                        <p className="text-xs text-slate-500">Chưa có bài tập tự luận.</p>
                      ) : (
                        <ul className="space-y-2">
                          {course.assignments.map((asg) => (
                            <li
                              key={asg.assignmentId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">
                                  {asg.title}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Hạn nộp: {new Date(asg.deadline).toLocaleString('vi-VN')}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {asg.isPublished ? (
                                  asg.isAbsent ? (
                                    <StatusBadge tone="danger" label="Vắng" />
                                  ) : asg.score !== null ? (
                                    <span className="font-mono font-bold text-brand-700">
                                      {asg.score.toFixed(2)}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-500">Chưa chấm</span>
                                  )
                                ) : (
                                  <StatusBadge tone="neutral" label="Chưa công bố" />
                                )}
                                <Link
                                  href={`/student/classes/${course.classId}/assignments/${asg.assignmentId}`}
                                  className="rounded-lg border border-brand-200 px-2 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-50"
                                >
                                  Mở
                                </Link>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Column 3: Pending Items with Direct Action Links */}
                  <div className="space-y-3">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <Clock className="h-3.5 w-3.5 text-sun-500" />
                      <span>Cần hoàn thành ({course.pendingItems.length})</span>
                    </h4>
                    {course.pendingItems.length === 0 ? (
                      <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4 text-center">
                        <CheckCircle2 className="mx-auto h-6 w-6 text-brand-600" />
                        <p className="mt-1.5 text-xs font-semibold text-brand-900">
                          Đã hoàn thành tất cả đầu việc hiện tại!
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {course.pendingItems.map((item) => {
                          const target = resolvePendingHref(course, item);
                          return (
                            <li
                              key={`${item.type}-${item.id}`}
                              className="flex flex-col justify-between gap-2 rounded-xl border border-sun-200 bg-sun-50/60 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <StatusBadge
                                    tone={item.type === 'QUIZ' ? 'brand' : 'sun'}
                                    label={item.type === 'QUIZ' ? 'Bài kiểm tra' : 'Bài tập'}
                                  />
                                  <p className="mt-1.5 text-xs font-semibold text-slate-900">
                                    {item.title}
                                  </p>
                                  {item.dueAt ? (
                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                      Hạn: {new Date(item.dueAt).toLocaleString('vi-VN')}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                              {target.gateLocked ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    toast.error(
                                      `Bạn cần hoàn thành tối thiểu ${VIDEO_GATE_THRESHOLD_PERCENT}% thời lượng video của chương để mở khóa bài kiểm tra này.`,
                                      'Chưa đủ điều kiện mở khóa',
                                    );
                                    router.push(target.href);
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>{target.ctaLabel}</span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <Link
                                  href={target.href}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                                >
                                  <span>{target.ctaLabel}</span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
