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
  AlertTriangle,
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
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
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
    ctaLabel: 'Làm Quiz',
    gateLocked: false,
  };
}

export default function StudentProgressPage() {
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
          403 — Dành riêng cho Sinh viên
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Màn hình Tiến độ học tập cá nhân (SCR-16) chỉ hiển thị dữ liệu học tập cho tài khoản{' '}
          <strong>Sinh viên</strong>. Giảng viên và cán bộ quản lý vui lòng sử dụng màn hình{' '}
          <strong>Tiến độ lớp học (SCR-17)</strong>.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-ptit-red-800"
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
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
              SCR-16 · Tiến độ học tập cá nhân
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Tổng quan học tập {dashboard?.fullName ? `— ${dashboard.fullName}` : ''}
              {dashboard?.studentCode ? (
                <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                  {dashboard.studentCode}
                </span>
              ) : null}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BookOpen className="h-3.5 w-3.5 text-ptit-red-700" />
              <span>Lớp học của tôi</span>
            </Link>
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* BR-26 Explicit Provisional Disclaimer Banner */}
        <div
          role="note"
          className="mt-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-0.5">
            <p className="font-bold text-amber-900">
              Lưu ý quy tắc BR-26: Điểm trung bình tạm tính không phải điểm học phần chính thức.
            </p>
            <p className="text-amber-800">
              {dashboard?.disclaimer ||
                'Các chỉ số trung bình trên hệ thống LMS chỉ mang tính theo dõi tiến độ từ điểm Quiz cao nhất và Bài tập đã công bố; điểm tổng kết chính thức được nhà trường quản lý tại hệ thống đào tạo.'}
            </p>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp học phần đã ghi danh</span>
            <BookOpen className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.totalClasses ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tổng số lớp đang theo dõi</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tiến độ xem Video trung bình</span>
            <TrendingUp className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {Math.round(dashboard?.averageVideoPercent ?? 0)}%
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-ptit-red-700 transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, dashboard?.averageVideoPercent ?? 0))}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Đầu việc đang chờ</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.totalPendingItems ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Quiz hoặc Bài tập chưa hoàn thành</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">TB tạm tính (chưa chính thức)</span>
            <Award className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-ptit-red-700">
            {dashboard?.overallProvisionalAverage !== null &&
            dashboard?.overallProvisionalAverage !== undefined
              ? dashboard.overallProvisionalAverage.toFixed(2)
              : 'Chưa có'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Không phải điểm học phần chính thức</p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc theo mã lớp, tên lớp, tên khóa học hoặc giảng viên..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-ptit-red-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ptit-red-600 focus:outline-none"
          >
            <option value="">Tất cả trạng thái lớp</option>
            <option value={ClassStatus.OPEN}>Đang mở (OPEN)</option>
            <option value={ClassStatus.CLOSED}>Đã đóng (CLOSED)</option>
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800"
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
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                {/* Course Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-slate-200 bg-slate-50/70 p-5 md:flex-row md:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-ptit-red-700 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {course.classCode}
                      </span>
                      <StatusBadge
                        tone={isClosed ? 'neutral' : 'success'}
                        withDot
                        label={isClosed ? 'Đã đóng (Chỉ xem)' : 'Đang mở'}
                      />
                      <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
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
                      <strong className="text-ptit-red-700">
                        {Math.round(course.overallVideoPercent)}%
                      </strong>
                    </p>
                  </div>

                  <Link
                    href={`/student/classes/${course.classId}/learn`}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ptit-red-800 md:self-auto"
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
                      <PlayCircle className="h-3.5 w-3.5 text-ptit-red-700" />
                      <span>Chương &amp; Video Gate ({VIDEO_GATE_THRESHOLD_PERCENT}%)</span>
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
                              className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-800">
                                  Chương {chapter.order}: {chapter.chapterTitle}
                                </p>
                                <span className="shrink-0 font-mono text-xs font-bold text-slate-700">
                                  {Math.round(chapter.percent)}%
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className={`h-full rounded-full ${
                                    gateUnlocked ? 'bg-emerald-600' : 'bg-ptit-red-600'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, chapter.percent))}%`,
                                  }}
                                />
                              </div>
                              <div className="mt-2 flex items-center gap-1 text-[11px]">
                                {chapter.bypassedNoVideo || chapter.videoCount === 0 ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Không yêu cầu video (BR-04)
                                  </span>
                                ) : chapter.quizUnlocked ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                    <Unlock className="h-3 w-3" />
                                    Đã mở khóa Quiz (&ge;{VIDEO_GATE_THRESHOLD_PERCENT}%)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                    <Lock className="h-3 w-3" />
                                    Chưa mở khóa Quiz (cần {VIDEO_GATE_THRESHOLD_PERCENT}%)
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
                        <ClipboardCheck className="h-3.5 w-3.5 text-ptit-red-700" />
                        <span>Điểm Quiz cao nhất (BR-09)</span>
                      </h4>
                      {course.quizzes.length === 0 ? (
                        <p className="text-xs text-slate-500">Chưa có bài Quiz được giao.</p>
                      ) : (
                        <ul className="space-y-2">
                          {course.quizzes.map((quiz) => (
                            <li
                              key={quiz.quizId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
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
                                      ? 'text-emerald-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {quiz.bestScore !== null ? quiz.bestScore.toFixed(2) : '—'}
                                </span>
                                <Link
                                  href={`/student/classes/${course.classId}/quizzes/${quiz.quizId}/results`}
                                  className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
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
                        <FileText className="h-3.5 w-3.5 text-ptit-red-700" />
                        <span>Điểm Bài tập Tự luận</span>
                      </h4>
                      {course.assignments.length === 0 ? (
                        <p className="text-xs text-slate-500">Chưa có bài tập tự luận.</p>
                      ) : (
                        <ul className="space-y-2">
                          {course.assignments.map((asg) => (
                            <li
                              key={asg.assignmentId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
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
                                    <span className="font-mono font-bold text-emerald-700">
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
                                  className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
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
                      <Clock className="h-3.5 w-3.5 text-amber-600" />
                      <span>Cần hoàn thành ({course.pendingItems.length})</span>
                    </h4>
                    {course.pendingItems.length === 0 ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                        <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                        <p className="mt-1.5 text-xs font-semibold text-emerald-900">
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
                              className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <StatusBadge
                                    tone={item.type === 'QUIZ' ? 'info' : 'warning'}
                                    label={item.type === 'QUIZ' ? 'Quiz' : 'Bài tập'}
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
                              <Link
                                href={target.href}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-ptit-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ptit-red-800"
                              >
                                {target.gateLocked ? <Lock className="h-3.5 w-3.5" /> : null}
                                <span>{target.ctaLabel}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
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
