'use client';

import {
  ClassMonitorResponseDto,
  ClassPostType,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  CourseStatus,
  PublicUser,
  ROLE_LABELS,
  StudentDashboardResponseDto,
  UserRole,
  UserStatus,
  VIDEO_GATE_THRESHOLD_PERCENT,
} from '@lms/shared';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  GraduationCap,
  Lock,
  MessageSquareText,
  Paperclip,
  PlayCircle,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChartItem,
  CalendarEventItem,
  MiniCalendarWidget,
  PerformanceGaugeWidget,
  VerticalBarChartWidget,
} from '@/components/dashboard/DashboardWidgets';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

export default function DashboardPage() {
  const router = useRouter();
  const toast = useToast();
  const { provider, currentUser, systemState, isLoading } = useDataProvider();

  const activeRole = currentUser?.role ?? UserRole.STUDENT;

  const [loadingData, setLoadingData] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [studentYearFilter, setStudentYearFilter] = useState<string>('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<ClassStatus | ''>('');

  // Role-specific datasets
  const [studentDashboard, setStudentDashboard] =
    useState<StudentDashboardResponseDto | null>(null);
  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [classMonitor, setClassMonitor] = useState<ClassMonitorResponseDto | null>(
    null,
  );
  const [courses, setCourses] = useState<CourseEntity[]>([]);
  const [recentUsers, setRecentUsers] = useState<PublicUser[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);

  const loadDashboard = useCallback(async () => {
    if (!currentUser) {
      return;
    }
    setLoadingData(true);
    setErrorMsg(null);
    try {
      switch (currentUser.role) {
        case UserRole.STUDENT: {
          const data = await provider.analytics.getStudentDashboard();
          setStudentDashboard(data);
          break;
        }
        case UserRole.LECTURER: {
          const list = await provider.classes.list({ scope: 'teaching' });
          setClasses(list);
          if (list[0]) {
            const monitor = await provider.analytics
              .getClassMonitor(list[0].id)
              .catch(() => null);
            setClassMonitor(monitor);
          } else {
            setClassMonitor(null);
          }
          break;
        }
        case UserRole.CONTENT_MANAGER: {
          const list = await provider.courses.list();
          setCourses(list);
          break;
        }
        case UserRole.ACADEMIC_STAFF: {
          const list = await provider.classes.list();
          setClasses(list);
          break;
        }
        case UserRole.ADMIN: {
          const [usersRes, courseList, classList] = await Promise.all([
            provider.users.list({ page: 1, limit: 6 }),
            provider.courses.list(),
            provider.classes.list(),
          ]);
          setRecentUsers(usersRes.items);
          setTotalUsers(usersRes.total);
          setCourses(courseList);
          setClasses(classList);
          break;
        }
      }
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải dữ liệu bảng điều khiển.',
      );
    } finally {
      setLoadingData(false);
    }
  }, [currentUser, provider]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Student derived data
  const studentCourses = useMemo(
    () => studentDashboard?.courses ?? [],
    [studentDashboard?.courses],
  );
  const continueLessons = studentDashboard?.continueLessons ?? [];

  const studentYears = useMemo(() => {
    const unique = new Set<number>();
    for (const c of studentCourses) {
      if (typeof c.year === 'number' && !Number.isNaN(c.year)) {
        unique.add(c.year);
      }
    }
    return Array.from(unique).sort((a, b) => b - a);
  }, [studentCourses]);

  const filteredStudentCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studentCourses.filter((c) => {
      if (studentYearFilter && String(c.year) !== studentYearFilter) {
        return false;
      }
      if (studentStatusFilter && c.classStatus !== studentStatusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        c.className.toLowerCase().includes(q) ||
        c.classCode.toLowerCase().includes(q) ||
        c.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [searchTerm, studentCourses, studentStatusFilter, studentYearFilter]);

  const studentPendingQuizzes = useMemo(() => {
    return studentCourses.flatMap((course) =>
      course.pendingItems
        .filter((item) => item.type === 'QUIZ')
        .map((item) => {
          const chapter = item.chapterId
            ? course.chapters.find((c) => c.chapterId === item.chapterId)
            : undefined;
          const quizInfo = course.quizzes.find((q) => q.quizId === item.id);
          const isLecturerLocked = Boolean(quizInfo?.isLockedForStudent);
          const videoGateLocked = Boolean(
            chapter &&
              !chapter.quizUnlocked &&
              !chapter.bypassedNoVideo &&
              chapter.videoCount > 0,
          );
          return {
            course,
            item,
            isLecturerLocked,
            lockReason: quizInfo?.lockReason ?? null,
            videoGateLocked,
          };
        }),
    );
  }, [studentCourses]);

  const upcomingForumTasks = useMemo(() => {
    const list = studentCourses.flatMap((course) =>
      (course.upcomingForumTasks ?? []).map((task) => ({
        ...task,
        classCode: course.classCode,
        className: course.className,
      })),
    );
    return list.sort(
      (a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
    );
  }, [studentCourses]);

  const studentCalendarEvents: CalendarEventItem[] = useMemo(() => {
    const list: CalendarEventItem[] = [];
    for (const entry of studentPendingQuizzes) {
      if (entry.item.dueAt) {
        list.push({
          id: `QUIZ-${entry.item.id}`,
          dateIso: entry.item.dueAt,
          title: entry.item.title,
          subtitle: `${entry.course.classCode} · Hạn ${new Date(
            entry.item.dueAt,
          ).toLocaleDateString('vi-VN')}`,
          href: `/student/classes/${entry.course.classId}/learn`,
          tone: 'brand',
        });
      }
    }
    for (const task of upcomingForumTasks) {
      if (task.deadline) {
        list.push({
          id: `FORUM-${task.id}`,
          dateIso: task.deadline,
          title: task.title,
          subtitle: `${task.classCode} · Diễn đàn · Hạn ${new Date(
            task.deadline,
          ).toLocaleDateString('vi-VN')}`,
          href: `/student/classes/${task.classId}/learn?tab=forum`,
          tone: 'sun',
        });
      }
    }
    return list.sort(
      (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime(),
    );
  }, [studentPendingQuizzes, upcomingForumTasks]);

  const studentChartItems: BarChartItem[] = useMemo(() => {
    return studentCourses.slice(0, 5).map((course) => ({
      key: course.classId,
      label: course.classCode,
      primary: Math.round(course.videoCompletionPercent),
      secondary: Math.round(course.completionPercent),
      unit: '%',
    }));
  }, [studentCourses]);

  const handlePendingQuizClick = (entry: {
    course: StudentDashboardResponseDto['courses'][number];
    item: StudentDashboardResponseDto['courses'][number]['pendingItems'][number];
    isLecturerLocked: boolean;
    lockReason: string | null;
    videoGateLocked: boolean;
  }) => {
    if (entry.isLecturerLocked) {
      toast.error(
        entry.lockReason || 'Bài kiểm tra này hiện đang bị giảng viên khóa.',
        'Bài kiểm tra đang bị khóa',
      );
      return;
    }
    if (entry.videoGateLocked) {
      toast.error(
        `Bạn cần xem tối thiểu ${VIDEO_GATE_THRESHOLD_PERCENT}% thời lượng video của chương này trước khi làm bài kiểm tra.`,
        'Chưa đủ điều kiện làm bài',
      );
      router.push(
        `/student/classes/${entry.course.classId}/learn${
          entry.item.chapterId
            ? `?chapterId=${encodeURIComponent(entry.item.chapterId)}`
            : ''
        }`,
      );
      return;
    }
    router.push(
      `/student/classes/${entry.course.classId}/quizzes/${entry.item.id}/attempt`,
    );
  };

  if (!currentUser) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-brand-900/[0.08] bg-gradient-to-r from-white via-brand-50/40 to-sun-50/60 p-6 shadow-[0_2px_10px_rgba(17,74,34,0.03)] sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Xin chào, {currentUser.fullName}
            </h1>
            <StatusBadge tone="brand" withDot label={ROLE_LABELS[activeRole]} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {activeRole === UserRole.STUDENT &&
              'Hôm nay bạn muốn tiếp tục bài giảng hay hoàn thành bài tập nào?'}
            {activeRole === UserRole.LECTURER &&
              'Theo dõi lớp giảng dạy, bài kiểm tra trắc nghiệm và giám sát tiến độ sinh viên.'}
            {activeRole === UserRole.CONTENT_MANAGER &&
              'Quản lý kho khóa học mẫu, đề cương bài giảng và học liệu số.'}
            {activeRole === UserRole.ACADEMIC_STAFF &&
              'Điều phối lớp học phần, phân công giảng dạy và đóng lớp học phần.'}
            {activeRole === UserRole.ADMIN &&
              'Tổng quan vận hành hệ thống, người dùng và nhật ký an toàn.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingData || isLoading}
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-xs font-semibold text-brand-800 transition hover:bg-brand-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`}
            />
            <span>Làm mới</span>
          </button>
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            <span>Hồ sơ cá nhân</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {/* ROLE: STUDENT */}
      {activeRole === UserRole.STUDENT ? (
        <div className="space-y-5">
          {/* Row 1 */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <PlayCircle className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Tiếp tục bài học
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Quay lại đúng bài giảng đang học dở ở các lớp đang mở
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-brand-800">
                      {studentDashboard?.totalClasses ?? 0} lớp
                    </span>
                    <span className="rounded-lg bg-brand-100 px-2.5 py-1 text-brand-800">
                      {studentDashboard?.completedClassesCount ?? 0} đã hoàn thành
                    </span>
                    <span className="rounded-lg bg-sun-100 px-2.5 py-1 text-sun-800">
                      {studentDashboard?.totalPendingItems ?? 0} việc chờ
                    </span>
                  </div>
                </div>

                {continueLessons.length > 0 ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {continueLessons.slice(0, 4).map((item) => (
                      <div
                        key={`${item.classId}-${item.lessonId}`}
                        className="flex flex-col justify-between rounded-2xl border border-brand-200 bg-gradient-to-br from-white to-brand-50/50 p-4 transition hover:border-brand-400 hover:shadow-sm"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-lg bg-brand-700 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                              {item.classCode}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-brand-700">
                              {Math.round(item.completionPercent)}% lớp
                            </span>
                          </div>
                          <h3 className="mt-2 truncate text-sm font-bold text-slate-900">
                            {item.className}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-slate-600">
                            {item.chapterTitle}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs font-semibold text-brand-800">
                            <BookOpen className="h-3.5 w-3.5 shrink-0 text-brand-600" />
                            <span className="truncate">{item.lessonTitle}</span>
                          </p>

                          <div className="mt-3">
                            <div className="flex items-center justify-between text-[11px] text-slate-600">
                              <span>Video đã xem</span>
                              <span className="font-mono font-bold text-brand-700">
                                {Math.round(item.videoPercent)}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-brand-100">
                              <div
                                className="h-full rounded-full bg-brand-600 transition-all"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, item.videoPercent),
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <Link
                          href={`/student/classes/${item.classId}/learn?chapterId=${encodeURIComponent(
                            item.chapterId,
                          )}&lessonId=${encodeURIComponent(item.lessonId)}`}
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          <span>Tiếp tục học</span>
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (studentDashboard?.totalClasses ?? 0) > 0 ? (
                  <div className="mt-5 flex flex-col items-center rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/80 to-sun-50/70 p-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      <Award className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-slate-900">
                      Chúc mừng! Bạn đã hoàn thành tất cả các lớp học đang mở
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Bạn có thể xem lại bài giảng, tài liệu hoặc diễn đàn trong danh sách lớp học của mình.
                    </p>
                    <Link
                      href="/student/classes"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
                    >
                      <span>Xem lớp học của tôi</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : (
                  <div className="mt-5 flex flex-col items-center rounded-2xl border border-brand-100 bg-brand-50/40 p-6 text-center">
                    <BookOpen className="h-7 w-7 text-brand-600" />
                    <p className="mt-2 text-xs font-semibold text-slate-800">
                      Bạn chưa ghi danh vào lớp học phần nào.
                    </p>
                    <Link
                      href="/student/classes"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <span>Đi đến Lớp học của tôi</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-4">
              <MiniCalendarWidget events={studentCalendarEvents} />
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <VerticalBarChartWidget
                title="Tiến độ hoàn thành theo lớp"
                subtitle="So sánh tỷ lệ xem video và mức độ hoàn thành lớp"
                primaryLabel="Video (%)"
                secondaryLabel="Hoàn thành (%)"
                items={studentChartItems}
                maxScale={100}
              />
            </div>

            <div className="lg:col-span-3">
              <PerformanceGaugeWidget
                title="Tiến độ hoàn thành chung"
                subtitle="Trung bình tất cả lớp học phần"
                value={studentDashboard?.averageCompletionPercent ?? 0}
                maxValue={100}
                suffix="%"
                caption={`${studentDashboard?.completedClassesCount ?? 0}/${
                  studentDashboard?.totalClasses ?? 0
                } lớp đã hoàn thành`}
              />
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Bài kiểm tra đang chờ
                  </h3>
                  <StatusBadge
                    tone={studentPendingQuizzes.length > 0 ? 'sun' : 'success'}
                    label={`${studentPendingQuizzes.length} bài`}
                  />
                </div>

                {studentPendingQuizzes.length === 0 ? (
                  <div className="mt-6 flex flex-col items-center rounded-xl bg-brand-50/70 p-5 text-center">
                    <CheckCircle2 className="h-7 w-7 text-brand-600" />
                    <p className="mt-2 text-xs font-semibold text-brand-900">
                      Bạn đã hoàn thành tất cả bài kiểm tra hiện tại!
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {studentPendingQuizzes.slice(0, 4).map((entry) => {
                      const isLocked = entry.isLecturerLocked || entry.videoGateLocked;
                      return (
                        <li key={`quiz-${entry.course.classId}-${entry.item.id}`}>
                          <button
                            type="button"
                            onClick={() => handlePendingQuizClick(entry)}
                            className="flex w-full items-start justify-between gap-2 rounded-xl border border-brand-100 px-3 py-2.5 text-left transition hover:border-brand-300 hover:bg-brand-50/50"
                          >
                            <div className="flex min-w-0 items-start gap-2">
                              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                                {isLocked ? (
                                  <Lock className="h-3.5 w-3.5 text-sun-700" />
                                ) : (
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-900">
                                  {entry.item.title}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  {entry.course.classCode}
                                  {entry.item.dueAt
                                    ? ` · Hạn ${new Date(
                                        entry.item.dueAt,
                                      ).toLocaleDateString('vi-VN')}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                entry.isLecturerLocked
                                  ? 'bg-rose-100 text-rose-700'
                                  : entry.videoGateLocked
                                    ? 'bg-sun-100 text-sun-800'
                                    : 'bg-brand-100 text-brand-800'
                              }`}
                            >
                              {entry.isLecturerLocked
                                ? 'Đang bị khóa'
                                : entry.videoGateLocked
                                  ? 'Cần 80% video'
                                  : 'Làm ngay'}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <Link
                href="/student/progress"
                className="mt-4 inline-flex items-center justify-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
              >
                <span>Xem chi tiết tiến độ học tập</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Row 3 */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Lớp học phần của tôi ({filteredStudentCourses.length})
                </h3>
                <Link
                  href="/student/classes"
                  className="text-xs font-semibold text-brand-700 hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm tên hoặc mã lớp..."
                    className="h-8 w-full rounded-lg border border-brand-200 bg-brand-50/40 pl-8 pr-2.5 text-xs focus:border-brand-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={studentYearFilter}
                  onChange={(e) => setStudentYearFilter(e.target.value)}
                  className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
                >
                  <option value="">Tất cả năm học</option>
                  {studentYears.map((y) => (
                    <option key={y} value={String(y)}>
                      Năm {y}
                    </option>
                  ))}
                </select>
                <select
                  value={studentStatusFilter}
                  onChange={(e) =>
                    setStudentStatusFilter(e.target.value as ClassStatus | '')
                  }
                  className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value={ClassStatus.OPEN}>Đang mở</option>
                  <option value={ClassStatus.CLOSED}>Đã đóng</option>
                </select>
              </div>

              {filteredStudentCourses.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="Chưa có lớp học phù hợp"
                    description="Hãy thử thay đổi bộ lọc năm học, trạng thái hoặc từ khóa tìm kiếm."
                  />
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {filteredStudentCourses.slice(0, 4).map((cls, index) => (
                    <Link
                      key={cls.classId}
                      href={`/student/classes/${cls.classId}/learn`}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                        index === 0
                          ? 'border-brand-400 bg-brand-50/40 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-brand-50/20'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                          <GraduationCap className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`truncate text-sm font-bold ${
                                index === 0 ? 'text-brand-800' : 'text-slate-900'
                              }`}
                            >
                              {cls.className}
                            </p>
                            <span className="rounded bg-sun-100 px-1.5 py-0.5 text-[10px] font-semibold text-sun-800">
                              {cls.year}
                            </span>
                          </div>
                          <p className="truncate text-xs text-slate-500">
                            {cls.classCode} · Video {Math.round(cls.videoCompletionPercent)}% ·{' '}
                            {cls.passedQuizzes}/{cls.totalQuizzes} trắc nghiệm đạt
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        tone={cls.isCompleted ? 'success' : 'warning'}
                        withDot
                        label={
                          cls.isCompleted
                            ? 'Đã hoàn thành'
                            : `${Math.round(cls.completionPercent)}% hoàn thành`
                        }
                      />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <MessageSquareText className="h-4 w-4 text-brand-600" />
                  <span>Nhiệm vụ &amp; Hạn chót diễn đàn</span>
                </h3>
                <Clock className="h-4 w-4 text-sun-500" />
              </div>

              {upcomingForumTasks.length === 0 ? (
                <div className="mt-6 rounded-xl bg-brand-50/50 p-5 text-center text-xs text-slate-500">
                  Hiện chưa có nhiệm vụ hay hạn chót diễn đàn nào sắp tới.
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {upcomingForumTasks.slice(0, 4).map((task) => (
                    <Link
                      key={`forum-task-${task.id}`}
                      href={`/student/classes/${task.classId}/learn?tab=forum`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-sun-200 bg-sun-50/60 p-3.5 transition hover:border-brand-300 hover:bg-sun-50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-brand-700 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                            {task.classCode}
                          </span>
                          <span className="rounded bg-sun-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-sun-800">
                            {task.type === ClassPostType.TASK
                              ? 'Nhiệm vụ'
                              : 'Thông báo'}
                          </span>
                          {task.attachmentCount > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-600">
                              <Paperclip className="h-3 w-3" />
                              {task.attachmentCount}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-slate-900">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          Hạn: {new Date(task.deadline).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">
                        <span>Mở diễn đàn</span>
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* ROLE: LECTURER */}
      {activeRole === UserRole.LECTURER ? (
        <LecturerDashboardSection
          classes={classes}
          monitor={classMonitor}
        />
      ) : null}

      {/* ROLE: CONTENT MANAGER */}
      {activeRole === UserRole.CONTENT_MANAGER ? (
        <ContentManagerDashboardSection courses={courses} />
      ) : null}

      {/* ROLE: ACADEMIC STAFF */}
      {activeRole === UserRole.ACADEMIC_STAFF ? (
        <AcademicStaffDashboardSection classes={classes} />
      ) : null}

      {/* ROLE: ADMIN */}
      {activeRole === UserRole.ADMIN ? (
        <AdminDashboardSection
          recentUsers={recentUsers}
          totalUsers={totalUsers}
          courses={courses}
          classes={classes}
          auditCount={systemState?.counts.audit_logs ?? 0}
        />
      ) : null}
    </div>
  );
}

function LecturerDashboardSection({
  classes,
  monitor,
}: {
  classes: ClassWithDetailsDto[];
  monitor: ClassMonitorResponseDto | null;
}) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');

  const featured = classes[0] ?? null;
  const chartItems: BarChartItem[] = (monitor?.completionDistribution ?? []).map(
    (b) => ({
      key: b.label,
      label: b.label,
      primary: b.count,
      unit: ' SV',
    }),
  );

  const years = useMemo(() => {
    const unique = new Set<number>();
    for (const c of classes) {
      const y = c.year ?? new Date(c.createdAt).getFullYear();
      if (!Number.isNaN(y)) unique.add(y);
    }
    return Array.from(unique).sort((a, b) => b - a);
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      const clsYear = cls.year ?? new Date(cls.createdAt).getFullYear();
      if (yearFilter && String(clsYear) !== yearFilter) return false;
      if (statusFilter && cls.status !== statusFilter) return false;
      if (!q) return true;
      return (
        cls.name.toLowerCase().includes(q) ||
        cls.code.toLowerCase().includes(q) ||
        cls.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [classes, search, statusFilter, yearFilter]);

  const attentionStudents = (monitor?.students ?? [])
    .filter((s) => s.pendingCount > 0 || !s.isCompleted)
    .slice(0, 4);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
          <div>
            <span className="text-xs font-semibold text-slate-500">
              Lớp phụ trách tiêu biểu
            </span>
            {featured ? (
              <>
                <h2 className="mt-2 text-base font-bold text-slate-900">
                  {featured.name}
                </h2>
                <p className="mt-0.5 text-xs text-brand-700">
                  {featured.code} · {featured.courseTitle}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-brand-50 p-3">
                    <p className="text-slate-500">Sĩ số</p>
                    <p className="mt-0.5 text-lg font-bold text-brand-800">
                      {featured.enrolledCount}/{featured.maxStudents}
                    </p>
                  </div>
                  <div className="rounded-xl bg-sun-50 p-3">
                    <p className="text-sun-800">Tài liệu</p>
                    <p className="mt-0.5 text-sm font-bold text-sun-800">
                      {formatBytes(featured.supplementaryUsedBytes || 0)}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Chưa có lớp học phần được phân công.
              </p>
            )}
          </div>
          {featured ? (
            <Link
              href={`/lecturer/classes/${featured.id}/quizzes`}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <span>Quản lý trắc nghiệm</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Tổng hợp giảng dạy</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3">
              <p className="text-[11px] text-slate-500">Tổng lớp phụ trách</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {classes.length}
              </p>
            </div>
            <div className="rounded-xl border border-sun-200 bg-sun-50 p-3">
              <p className="text-[11px] text-sun-800">Đang mở</p>
              <p className="mt-1 text-xl font-bold text-sun-800">
                {classes.filter((c) => c.status === ClassStatus.OPEN).length}
              </p>
            </div>
            <div className="rounded-xl border border-brand-100 bg-white p-3">
              <p className="text-[11px] text-slate-500">SV đang theo dõi</p>
              <p className="mt-1 text-xl font-bold text-brand-700">
                {monitor?.totalStudents ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-brand-100 bg-white p-3">
              <p className="text-[11px] text-slate-500">Video TB lớp</p>
              <p className="mt-1 text-xl font-bold text-brand-700">
                {Math.round(monitor?.averageVideoPercent ?? 0)}%
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4">
          <MiniCalendarWidget title="Lịch giảng dạy" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <VerticalBarChartWidget
            title="Phân bố hoàn thành lớp"
            subtitle={monitor?.classInfo.name ?? 'Phân bố tỷ lệ hoàn thành sinh viên'}
            primaryLabel="Số sinh viên"
            items={chartItems}
          />
        </div>
        <div className="lg:col-span-3">
          <PerformanceGaugeWidget
            title="Tỷ lệ hoàn thành trung bình"
            subtitle="Tiến độ video & trắc nghiệm"
            value={monitor?.averageCompletionPercent ?? 0}
            maxValue={100}
            suffix="%"
            caption={`${monitor?.completedStudentCount ?? 0}/${
              monitor?.totalStudents ?? 0
            } SV đã hoàn thành`}
          />
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tác vụ giảng viên</h3>
            <div className="mt-3 space-y-2">
              <Link
                href="/lecturer/classes"
                className="flex items-center justify-between rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-brand-50"
              >
                <span>Danh sách lớp giảng dạy</span>
                <ArrowRight className="h-3.5 w-3.5 text-brand-600" />
              </Link>
              <Link
                href="/lecturer/progress"
                className="flex items-center justify-between rounded-xl border border-brand-100 bg-brand-50/40 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-brand-50"
              >
                <span>Giám sát tiến độ lớp học</span>
                <ArrowRight className="h-3.5 w-3.5 text-brand-600" />
              </Link>
              <Link
                href="/academic/classes/closure"
                className="flex items-center justify-between rounded-xl border border-sun-200 bg-sun-50 px-3.5 py-2.5 text-xs font-semibold text-sun-800 hover:bg-sun-100"
              >
                <span>Xem trước điều kiện đóng lớp</span>
                <Lock className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Lớp giảng dạy ({filteredClasses.length})
            </h3>
            <Link
              href="/lecturer/classes"
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên hoặc mã lớp..."
                className="h-8 w-full rounded-lg border border-brand-200 bg-brand-50/40 pl-8 pr-2.5 text-xs focus:border-brand-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả năm học</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  Năm {y}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
              className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value={ClassStatus.OPEN}>Đang mở</option>
              <option value={ClassStatus.CLOSED}>Đã đóng</option>
            </select>
          </div>

          <div className="mt-4 space-y-2.5">
            {filteredClasses.length === 0 ? (
              <p className="text-xs text-slate-500">Không tìm thấy lớp giảng dạy phù hợp.</p>
            ) : (
              filteredClasses.slice(0, 4).map((cls) => (
                <Link
                  key={cls.id}
                  href={`/lecturer/classes/${cls.id}/quizzes`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 transition hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-slate-900">{cls.name}</p>
                      <span className="rounded bg-sun-100 px-1.5 py-0.5 text-[10px] font-semibold text-sun-800">
                        {cls.year ?? new Date(cls.createdAt).getFullYear()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {cls.code} · {cls.enrolledCount}/{cls.maxStudents} sinh viên
                    </p>
                  </div>
                  <StatusBadge
                    tone={cls.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
                    withDot
                    label={cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                  />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Sinh viên cần lưu ý</h3>
            <Link
              href="/lecturer/progress"
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              Chi tiết
            </Link>
          </div>
          <div className="mt-4 space-y-2">
            {attentionStudents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Các sinh viên đều đang theo kịp tiến độ lớp.
              </p>
            ) : (
              attentionStudents.map((s) => (
                <div
                  key={s.studentId}
                  className="flex items-center justify-between rounded-xl border border-sun-200 bg-sun-50/60 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{s.fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {s.studentCode} · Video {Math.round(s.overallVideoPercent)}% · Hoàn thành {Math.round(s.completionPercent)}%
                    </p>
                  </div>
                  <StatusBadge tone="warning" label={`${s.pendingCount} chờ`} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ContentManagerDashboardSection({ courses }: { courses: CourseEntity[] }) {
  const publishedCount = courses.filter(
    (c) => c.status === CourseStatus.PUBLISHED,
  ).length;
  const draftCount = courses.filter(
    (c) => c.status === CourseStatus.DRAFT,
  ).length;
  const publishRate =
    courses.length > 0 ? Math.round((publishedCount / courses.length) * 100) : 0;

  const chartItems: BarChartItem[] = courses.slice(0, 5).map((course) => ({
    key: course.id,
    label: course.code,
    primary: course.chapters.length,
    secondary: course.chapters.reduce((sum, ch) => sum + ch.lessons.length, 0),
  }));

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Thống kê học liệu</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-brand-50 p-3">
              <p className="text-[11px] text-slate-500">Tổng khóa học</p>
              <p className="mt-1 text-2xl font-bold text-brand-800">
                {courses.length}
              </p>
            </div>
            <div className="rounded-xl bg-sun-100 p-3">
              <p className="text-[11px] text-sun-800">Bản nháp</p>
              <p className="mt-1 text-2xl font-bold text-sun-800">{draftCount}</p>
            </div>
          </div>
          <Link
            href="/content/courses"
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <FolderKanban className="h-4 w-4" />
            <span>Mở kho khóa học</span>
          </Link>
        </div>

        <div className="lg:col-span-4">
          <PerformanceGaugeWidget
            title="Tỷ lệ xuất bản"
            subtitle="Khóa học sẵn sàng giảng dạy"
            value={publishRate}
            maxValue={100}
            suffix="%"
          />
        </div>

        <div className="lg:col-span-4">
          <MiniCalendarWidget title="Lịch biên tập" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <VerticalBarChartWidget
            title="Cấu trúc khóa học"
            subtitle="Số chương và bài học theo từng môn"
            primaryLabel="Số chương"
            secondaryLabel="Số bài học"
            items={chartItems}
          />
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Danh sách khóa học</h3>
            <Link
              href="/content/courses"
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {courses.slice(0, 4).map((course) => (
              <Link
                key={course.id}
                href={`/content/courses/${course.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50/30"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {course.title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {course.code} · {course.chapters.length} chương
                  </p>
                </div>
                <StatusBadge
                  tone={
                    course.status === CourseStatus.PUBLISHED
                      ? 'success'
                      : course.status === CourseStatus.DRAFT
                        ? 'warning'
                        : 'neutral'
                  }
                  label={
                    course.status === CourseStatus.PUBLISHED
                      ? 'Đã xuất bản'
                      : course.status === CourseStatus.DRAFT
                        ? 'Bản nháp'
                        : 'Lưu trữ'
                  }
                />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function AcademicStaffDashboardSection({
  classes,
}: {
  classes: ClassWithDetailsDto[];
}) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');

  const openClasses = classes.filter((c) => c.status === ClassStatus.OPEN);
  const closedClasses = classes.filter((c) => c.status === ClassStatus.CLOSED);
  const totalEnrolled = classes.reduce((s, c) => s + c.enrolledCount, 0);
  const totalCap = classes.reduce((s, c) => s + c.maxStudents, 0);
  const fillRate = totalCap > 0 ? Math.round((totalEnrolled / totalCap) * 100) : 0;

  const years = useMemo(() => {
    const unique = new Set<number>();
    for (const c of classes) {
      const y = c.year ?? new Date(c.createdAt).getFullYear();
      if (!Number.isNaN(y)) unique.add(y);
    }
    return Array.from(unique).sort((a, b) => b - a);
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      const clsYear = cls.year ?? new Date(cls.createdAt).getFullYear();
      if (yearFilter && String(clsYear) !== yearFilter) return false;
      if (statusFilter && cls.status !== statusFilter) return false;
      if (!q) return true;
      return (
        cls.name.toLowerCase().includes(q) ||
        cls.code.toLowerCase().includes(q) ||
        cls.lecturerName.toLowerCase().includes(q)
      );
    });
  }, [classes, search, statusFilter, yearFilter]);

  const chartItems: BarChartItem[] = classes.slice(0, 5).map((cls) => ({
    key: cls.id,
    label: cls.code,
    primary: cls.enrolledCount,
    secondary: cls.maxStudents,
  }));

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900">Điều phối lớp học phần</h3>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-brand-50 p-3">
              <p className="text-[11px] text-slate-500">Đang mở</p>
              <p className="mt-1 text-2xl font-bold text-brand-800">
                {openClasses.length}
              </p>
            </div>
            <div className="rounded-xl bg-sun-100 p-3">
              <p className="text-[11px] text-sun-800">Đã đóng</p>
              <p className="mt-1 text-2xl font-bold text-sun-800">
                {closedClasses.length}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link
              href="/academic/classes"
              className="inline-flex items-center justify-center rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Quản lý lớp
            </Link>
            <Link
              href="/academic/classes/closure"
              className="inline-flex items-center justify-center rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100"
            >
              Đóng lớp
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4">
          <PerformanceGaugeWidget
            title="Tỷ lệ lấp đầy sĩ số"
            subtitle={`${totalEnrolled}/${totalCap} sinh viên`}
            value={fillRate}
            maxValue={100}
            suffix="%"
          />
        </div>

        <div className="lg:col-span-4">
          <MiniCalendarWidget title="Lịch học vụ" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <VerticalBarChartWidget
            title="Sĩ số theo lớp học phần"
            subtitle="So sánh đã ghi danh và chỉ tiêu tối đa"
            primaryLabel="Đã ghi danh"
            secondaryLabel="Sĩ số tối đa"
            items={chartItems}
          />
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Danh sách lớp học phần ({filteredClasses.length})
            </h3>
            <Link
              href="/academic/classes"
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              Quản lý chi tiết
            </Link>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên hoặc mã lớp..."
                className="h-8 w-full rounded-lg border border-brand-200 bg-brand-50/40 pl-8 pr-2.5 text-xs focus:border-brand-600 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả năm học</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  Năm {y}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
              className="h-8 rounded-lg border border-brand-200 bg-white px-2 text-xs focus:border-brand-600 focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value={ClassStatus.OPEN}>Đang mở</option>
              <option value={ClassStatus.CLOSED}>Đã đóng</option>
            </select>
          </div>

          <div className="mt-4 space-y-2.5">
            {filteredClasses.length === 0 ? (
              <p className="text-xs text-slate-500">Không có lớp học phần phù hợp.</p>
            ) : (
              filteredClasses.slice(0, 4).map((cls) => (
                <Link
                  key={cls.id}
                  href={`/academic/classes/${cls.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-slate-900">{cls.name}</p>
                      <span className="rounded bg-sun-100 px-1.5 py-0.5 text-[10px] font-semibold text-sun-800">
                        {cls.year ?? new Date(cls.createdAt).getFullYear()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {cls.code} · GV: {cls.lecturerName} · {cls.enrolledCount}/
                      {cls.maxStudents} SV
                    </p>
                  </div>
                  <StatusBadge
                    tone={cls.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
                    label={cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                  />
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminDashboardSection({
  recentUsers,
  totalUsers,
  courses,
  classes,
  auditCount,
}: {
  recentUsers: PublicUser[];
  totalUsers: number;
  courses: CourseEntity[];
  classes: ClassWithDetailsDto[];
  auditCount: number;
}) {
  const activeUsersCount = recentUsers.filter(
    (u) => u.status === UserStatus.ACTIVE,
  ).length;
  const activeRatio =
    recentUsers.length > 0
      ? Math.round((activeUsersCount / recentUsers.length) * 100)
      : 100;

  const chartItems: BarChartItem[] = [
    { key: 'users', label: 'Tài khoản', primary: totalUsers },
    { key: 'courses', label: 'Khóa học', primary: courses.length },
    { key: 'classes', label: 'Lớp học', primary: classes.length },
    { key: 'logs', label: 'Nhật ký', primary: auditCount },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tổng tài khoản</span>
            <Users className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalUsers}</p>
          <Link
            href="/admin/users"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <span>Quản lý người dùng</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Khóa học mẫu</span>
            <FolderKanban className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{courses.length}</p>
          <Link
            href="/content/courses"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <span>Mở kho khóa học</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Lớp học phần</span>
            <Award className="h-4 w-4 text-sun-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{classes.length}</p>
          <Link
            href="/academic/classes"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <span>Điều phối lớp học</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Nhật ký hệ thống</span>
            <Activity className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{auditCount}</p>
          <Link
            href="/admin/audit-logs"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            <span>Tra cứu nhật ký</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <VerticalBarChartWidget
            title="Quy mô dữ liệu toàn hệ thống"
            subtitle="Số lượng bản ghi lõi đang hoạt động"
            primaryLabel="Số bản ghi"
            items={chartItems}
          />
        </div>
        <div className="lg:col-span-3">
          <PerformanceGaugeWidget
            title="Tài khoản hoạt động"
            subtitle="Trên danh sách mới nhất"
            value={activeRatio}
            maxValue={100}
            suffix="%"
          />
        </div>
        <div className="lg:col-span-4">
          <MiniCalendarWidget title="Lịch vận hành" />
        </div>
      </div>

      <div className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Tài khoản gần đây</h3>
          <Link
            href="/admin/users"
            className="text-xs font-semibold text-brand-700 hover:underline"
          >
            Xem toàn bộ
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recentUsers.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/30 px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">
                  {user.fullName}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
              <StatusBadge
                tone={user.status === UserStatus.ACTIVE ? 'success' : 'danger'}
                label={user.status === UserStatus.ACTIVE ? 'Hoạt động' : 'Khóa'}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
