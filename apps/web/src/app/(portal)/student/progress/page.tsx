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
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Lock,
  MessageSquareText,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

function resolvePendingAction(
  course: StudentCourseDashboardItemDto,
  item: StudentPendingItemDto,
): {
  href: string;
  ctaLabel: string;
  videoGateLocked: boolean;
  isLecturerLocked: boolean;
  lockReason: string | null;
} {
  if (item.type === 'FORUM_TASK') {
    return {
      href: `/student/classes/${course.classId}/learn?tab=forum`,
      ctaLabel: 'Mở diễn đàn lớp',
      videoGateLocked: false,
      isLecturerLocked: false,
      lockReason: null,
    };
  }

  const quizInfo = course.quizzes.find((q) => q.quizId === item.id);
  const isLecturerLocked = Boolean(quizInfo?.isLockedForStudent);
  if (isLecturerLocked) {
    return {
      href: `/student/classes/${course.classId}/learn`,
      ctaLabel: 'Đang bị khóa',
      videoGateLocked: false,
      isLecturerLocked: true,
      lockReason:
        quizInfo?.lockReason ?? 'Bài kiểm tra này hiện đang bị giảng viên khóa.',
    };
  }

  const chapter = item.chapterId
    ? course.chapters.find((c) => c.chapterId === item.chapterId)
    : undefined;
  const videoGateLocked = Boolean(
    chapter &&
      !chapter.quizUnlocked &&
      !chapter.bypassedNoVideo &&
      chapter.videoCount > 0,
  );
  if (videoGateLocked) {
    return {
      href: `/student/classes/${course.classId}/learn${
        item.chapterId ? `?chapterId=${encodeURIComponent(item.chapterId)}` : ''
      }`,
      ctaLabel: `Xem đủ ${VIDEO_GATE_THRESHOLD_PERCENT}% video`,
      videoGateLocked: true,
      isLecturerLocked: false,
      lockReason: null,
    };
  }

  return {
    href: `/student/classes/${course.classId}/quizzes/${item.id}/attempt`,
    ctaLabel: 'Làm bài kiểm tra',
    videoGateLocked: false,
    isLecturerLocked: false,
    lockReason: null,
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
  const [yearFilter, setYearFilter] = useState<string>('');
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

  const yearOptions = useMemo(() => {
    const unique = new Set<number>();
    for (const c of dashboard?.courses ?? []) {
      if (typeof c.year === 'number' && !Number.isNaN(c.year)) {
        unique.add(c.year);
      }
    }
    return Array.from(unique).sort((a, b) => b - a);
  }, [dashboard?.courses]);

  const filteredCourses = useMemo(() => {
    const courses = dashboard?.courses ?? [];
    const q = search.trim().toLowerCase();
    return courses.filter((course) => {
      if (yearFilter && String(course.year) !== yearFilter) {
        return false;
      }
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
  }, [dashboard?.courses, search, statusFilter, yearFilter]);

  if (currentUser && !isStudent) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-700">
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
              Theo dõi tỷ lệ hoàn thành bài giảng video (≥ {VIDEO_GATE_THRESHOLD_PERCENT}%) và kết quả hoàn thành bài kiểm tra trắc nghiệm (&gt; 50%) theo từng lớp học phần.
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
          <p className="mt-1 text-xs text-brand-700">
            {dashboard?.completedClassesCount ?? 0} lớp đã hoàn thành
          </p>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Hoàn thành trung bình</span>
            <CheckCircle2 className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-brand-700">
            {Math.round(dashboard?.averageCompletionPercent ?? 0)}%
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
            <div
              className="h-full rounded-full bg-brand-600 transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, dashboard?.averageCompletionPercent ?? 0))}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tiến độ xem video TB</span>
            <TrendingUp className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {Math.round(dashboard?.averageVideoPercent ?? 0)}%
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
            <div
              className="h-full rounded-full bg-brand-500 transition-all"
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
          <p className="mt-1 text-xs text-sun-800">Trắc nghiệm hoặc nhiệm vụ diễn đàn</p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="grid gap-3 sm:grid-cols-4">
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
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">Tất cả năm học</option>
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                Năm {y}
              </option>
            ))}
          </select>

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
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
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
            const completionPct = Math.min(
              100,
              Math.max(0, Math.round(course.completionPercent)),
            );
            return (
              <article
                key={course.classId}
                className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-[0_2px_10px_rgba(17,74,34,0.03)]"
              >
                {/* Course Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-brand-100 bg-brand-50/40 p-5 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {course.classCode}
                      </span>
                      <span className="rounded-lg border border-sun-200 bg-sun-100 px-2 py-0.5 text-[11px] font-semibold text-sun-800">
                        Năm {course.year}
                      </span>
                      <StatusBadge
                        tone={course.isCompleted ? 'success' : 'warning'}
                        withDot
                        label={course.isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành'}
                      />
                      <StatusBadge
                        tone={isClosed ? 'neutral' : 'brand'}
                        label={isClosed ? 'Đã đóng (Chỉ xem)' : 'Đang mở'}
                      />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {course.className} — {course.courseTitle}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Giảng viên: <strong className="text-slate-800">{course.lecturerName}</strong>
                      {' · '}
                      Video:{' '}
                      <strong className="text-brand-700">
                        {Math.round(course.videoCompletionPercent)}%
                      </strong>
                      {' · '}
                      Trắc nghiệm đạt (&gt; 50%):{' '}
                      <strong className="text-brand-700">
                        {course.passedQuizzes}/{course.totalQuizzes}
                      </strong>
                    </p>
                    <div className="max-w-md pt-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                        <span>Hoàn thành lớp học</span>
                        <span className="font-mono text-brand-700">{completionPct}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-brand-100">
                        <div
                          className="h-full rounded-full bg-brand-600 transition-all"
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>
                    </div>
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
                  {/* Column 1: Chapters Video Progress */}
                  <div className="space-y-3">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <PlayCircle className="h-3.5 w-3.5 text-brand-600" />
                      <span>Tiến độ video theo chương</span>
                    </h4>
                    {course.chapters.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có chương bài giảng.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {course.chapters.map((chapter) => {
                          const videoCompleted =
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
                                    videoCompleted ? 'bg-brand-600' : 'bg-sun-400'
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
                                    Chương tài liệu (không có video)
                                  </span>
                                ) : videoCompleted ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-brand-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Đã hoàn thành video (≥ {VIDEO_GATE_THRESHOLD_PERCENT}%)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-sun-800">
                                    <Clock className="h-3 w-3" />
                                    Cần xem ≥ {VIDEO_GATE_THRESHOLD_PERCENT}% video
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Column 2: Quizzes Pass/Fail Status */}
                  <div className="space-y-3">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <ClipboardCheck className="h-3.5 w-3.5 text-brand-600" />
                      <span>Bài kiểm tra trắc nghiệm ({course.quizzes.length})</span>
                    </h4>
                    {course.quizzes.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có bài kiểm tra được giao.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {course.quizzes.map((quiz) => {
                          const pctLabel =
                            quiz.scorePercent !== null && quiz.scorePercent !== undefined
                              ? `${Math.round(quiz.scorePercent)}%`
                              : null;
                          return (
                            <li
                              key={quiz.quizId}
                              className="rounded-xl border border-slate-200 p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-slate-900">
                                    {quiz.title}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    Đã làm: {quiz.attemptsUsed} lượt
                                    {quiz.bestScore !== null
                                      ? ` · Điểm cao nhất: ${quiz.bestScore.toFixed(1)}/10${
                                          pctLabel ? ` (${pctLabel})` : ''
                                        }`
                                      : ''}
                                  </p>
                                </div>
                                <StatusBadge
                                  tone={
                                    quiz.passed
                                      ? 'success'
                                      : quiz.attemptsUsed > 0
                                        ? 'warning'
                                        : 'neutral'
                                  }
                                  label={
                                    quiz.passed
                                      ? 'Đã hoàn thành (> 50%)'
                                      : quiz.attemptsUsed > 0
                                        ? 'Chưa đạt'
                                        : 'Chưa làm'
                                  }
                                />
                              </div>

                              {quiz.isLockedForStudent ? (
                                <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    {quiz.lockReason ||
                                      'Bài kiểm tra này hiện đang bị giảng viên khóa.'}
                                  </span>
                                </div>
                              ) : null}

                              <div className="mt-2.5 flex justify-end">
                                <Link
                                  href={`/student/classes/${course.classId}/quizzes/${quiz.quizId}/results`}
                                  className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-50"
                                >
                                  Chi tiết kết quả
                                </Link>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Column 3: Pending Items */}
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
                          const target = resolvePendingAction(course, item);
                          const isForum = item.type === 'FORUM_TASK';
                          return (
                            <li
                              key={`${item.type}-${item.id}`}
                              className="flex flex-col justify-between gap-2 rounded-xl border border-sun-200 bg-sun-50/60 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <StatusBadge
                                    tone={isForum ? 'sun' : 'brand'}
                                    label={isForum ? 'Nhiệm vụ diễn đàn' : 'Trắc nghiệm'}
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
                              {target.isLecturerLocked || target.videoGateLocked ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (target.isLecturerLocked) {
                                      toast.error(
                                        target.lockReason ||
                                          'Bài kiểm tra này hiện đang bị giảng viên khóa.',
                                        'Bài kiểm tra đang bị khóa',
                                      );
                                      return;
                                    }
                                    toast.error(
                                      `Bạn cần xem tối thiểu ${VIDEO_GATE_THRESHOLD_PERCENT}% thời lượng video của chương để làm bài kiểm tra này.`,
                                      'Chưa đủ điều kiện làm bài',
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
                                  {isForum ? (
                                    <MessageSquareText className="h-3.5 w-3.5" />
                                  ) : null}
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
