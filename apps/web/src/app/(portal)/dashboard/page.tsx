'use client';

import {
  AuditLogEntity,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  CourseStatus,
  ROLE_LABELS,
  StudentDashboardResponseDto,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  PlayCircle,
  TrendingUp,
  UserCircle,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

interface RoleDashboardState {
  studentDashboard: StudentDashboardResponseDto | null;
  classes: ClassWithDetailsDto[];
  courses: CourseEntity[];
  usersTotal: number;
  auditTotal: number;
  recentAudits: AuditLogEntity[];
}

const INITIAL_DASHBOARD_STATE: RoleDashboardState = {
  studentDashboard: null,
  classes: [],
  courses: [],
  usersTotal: 0,
  auditTotal: 0,
  recentAudits: [],
};

export default function DashboardPage() {
  const { provider, currentUser } = useDataProvider();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<RoleDashboardState>(INITIAL_DASHBOARD_STATE);

  const activeRole = currentUser?.role;

  const loadRoleDashboard = useCallback(async () => {
    if (!activeRole) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      switch (activeRole) {
        case UserRole.STUDENT: {
          const studentDashboard = await provider.analytics.getStudentDashboard();
          setData({ ...INITIAL_DASHBOARD_STATE, studentDashboard });
          break;
        }
        case UserRole.LECTURER: {
          const classes = await provider.classes.list({ scope: 'teaching' });
          setData({ ...INITIAL_DASHBOARD_STATE, classes });
          break;
        }
        case UserRole.CONTENT_MANAGER: {
          const courses = await provider.courses.list();
          setData({ ...INITIAL_DASHBOARD_STATE, courses });
          break;
        }
        case UserRole.ACADEMIC_STAFF: {
          const classes = await provider.classes.list();
          setData({ ...INITIAL_DASHBOARD_STATE, classes });
          break;
        }
        case UserRole.ADMIN: {
          const [usersRes, courses, classes, auditRes] = await Promise.all([
            provider.users.list({ page: 1, limit: 1 }),
            provider.courses.list(),
            provider.classes.list(),
            provider.auditLogs.list({ page: 1, limit: 5 }),
          ]);
          setData({
            studentDashboard: null,
            classes,
            courses,
            usersTotal: usersRes.total,
            auditTotal: auditRes.total,
            recentAudits: auditRes.items,
          });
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
      setLoading(false);
    }
  }, [activeRole, provider]);

  useEffect(() => {
    void loadRoleDashboard();
  }, [loadRoleDashboard]);

  if (!currentUser || !activeRole) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* User Summary Card */}
      <section className="rounded-xl border border-ptit-red-200 bg-gradient-to-r from-white via-white to-ptit-red-50/50 p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ptit-red-700 text-base font-bold text-white shadow-sm">
              {currentUser.fullName.trim().slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  {currentUser.fullName}
                </h2>
                <StatusBadge tone="ptit" label={ROLE_LABELS[activeRole]} />
                <StatusBadge
                  tone={currentUser.status === UserStatus.ACTIVE ? 'success' : 'danger'}
                  withDot
                  label={
                    currentUser.status === UserStatus.ACTIVE
                      ? 'Đang hoạt động'
                      : 'Vô hiệu hóa'
                  }
                />
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Tài khoản:{' '}
                <code className="font-mono font-semibold">{currentUser.username}</code>
                {' · '}
                Email: <span>{currentUser.email}</span>
                {currentUser.studentCode ? (
                  <>
                    {' · '}
                    Mã SV:{' '}
                    <code className="font-mono font-semibold">
                      {currentUser.studentCode}
                    </code>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-ptit-red-300 hover:bg-ptit-red-50 hover:text-ptit-red-800"
            >
              <UserCircle className="h-4 w-4 text-ptit-red-700" />
              <span>Hồ sơ &amp; Đổi mật khẩu</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12 shadow-sm">
          <Loader2 className="h-6 w-6 animate-spin text-ptit-red-700" />
          <span className="ml-2 text-sm text-slate-600">
            Đang tải không gian làm việc...
          </span>
        </div>
      ) : null}

      {/* STUDENT DASHBOARD */}
      {!loading && activeRole === UserRole.STUDENT ? (
        <StudentRoleDashboard dashboard={data.studentDashboard} />
      ) : null}

      {/* LECTURER DASHBOARD */}
      {!loading && activeRole === UserRole.LECTURER ? (
        <LecturerRoleDashboard classes={data.classes} />
      ) : null}

      {/* CONTENT MANAGER DASHBOARD */}
      {!loading && activeRole === UserRole.CONTENT_MANAGER ? (
        <ContentManagerRoleDashboard courses={data.courses} />
      ) : null}

      {/* ACADEMIC STAFF DASHBOARD */}
      {!loading && activeRole === UserRole.ACADEMIC_STAFF ? (
        <AcademicStaffRoleDashboard classes={data.classes} />
      ) : null}

      {/* ADMIN DASHBOARD */}
      {!loading && activeRole === UserRole.ADMIN ? (
        <AdminRoleDashboard
          usersTotal={data.usersTotal}
          courses={data.courses}
          classes={data.classes}
          auditTotal={data.auditTotal}
          recentAudits={data.recentAudits}
        />
      ) : null}
    </div>
  );
}

function StudentRoleDashboard({
  dashboard,
}: {
  dashboard: StudentDashboardResponseDto | null;
}) {
  const courses = dashboard?.courses ?? [];
  const pendingItems = courses.flatMap((course) =>
    course.pendingItems.map((item) => ({
      ...item,
      classId: course.classId,
      classCode: course.classCode,
      className: course.className,
    })),
  );

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đang học</span>
            <BookOpen className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.totalClasses ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Lớp học phần đã ghi danh</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tiến độ video TB</span>
            <TrendingUp className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {Math.round(dashboard?.averageVideoPercent ?? 0)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Yêu cầu ≥ 80% để mở khóa Quiz</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Đầu việc cần làm</span>
            <ClipboardList className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.totalPendingItems ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Bài kiểm tra hoặc bài tập chờ</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Điểm TB tạm tính</span>
            <Award className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-ptit-red-700">
            {dashboard?.overallProvisionalAverage !== null &&
            dashboard?.overallProvisionalAverage !== undefined
              ? dashboard.overallProvisionalAverage.toFixed(2)
              : 'Chưa có'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tính trên các điểm đã công bố</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Lớp học của tôi</h3>
              <p className="text-xs text-slate-500">
                Truy cập nhanh bài giảng video, Quiz và bài tập
              </p>
            </div>
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {courses.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Bạn chưa ghi danh lớp học phần nào"
                description="Liên hệ NV Giáo vụ hoặc sử dụng chức năng tạo dữ liệu mẫu để trải nghiệm."
                icon={<BookOpen className="h-6 w-6" />}
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {courses.slice(0, 4).map((course) => {
                const unlockedCount = course.chapters.filter((c) => c.quizUnlocked).length;
                return (
                  <div
                    key={course.classId}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-ptit-red-300 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {course.classCode}
                        </span>
                        <StatusBadge
                          tone={
                            course.classStatus === ClassStatus.CLOSED ? 'neutral' : 'success'
                          }
                          label={
                            course.classStatus === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'
                          }
                        />
                      </div>
                      <h4 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                        {course.className}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Giảng viên: {course.lecturerName} · Mở khóa {unlockedCount}/
                        {course.chapters.length} chương
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              course.overallVideoPercent >= 80
                                ? 'bg-emerald-600'
                                : 'bg-ptit-red-600'
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, course.overallVideoPercent))}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {Math.round(course.overallVideoPercent)}%
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/student/classes/${course.classId}/learn`}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-ptit-red-800"
                    >
                      <PlayCircle className="h-4 w-4" />
                      <span>Vào học</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Đầu việc cần hoàn thành</h3>
              <p className="text-xs text-slate-500">Quiz và bài tập đang mở</p>
            </div>
            <Link
              href="/student/progress"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
            >
              <span>Tiến độ chi tiết</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {pendingItems.length === 0 ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Bạn đã hoàn thành toàn bộ đầu việc hiện tại.</span>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {pendingItems.slice(0, 6).map((item) => {
                const href =
                  item.type === 'ASSIGNMENT'
                    ? `/student/classes/${item.classId}/assignments/${item.id}`
                    : `/student/classes/${item.classId}/learn`;
                return (
                  <Link
                    key={`${item.classId}-${item.type}-${item.id}`}
                    href={href}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-ptit-red-300 hover:bg-ptit-red-50/30"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={item.type === 'QUIZ' ? 'info' : 'warning'}
                          label={item.type === 'QUIZ' ? 'Quiz' : 'Bài tập'}
                        />
                        <span className="font-mono text-[11px] text-slate-500">
                          {item.classCode}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-semibold text-slate-900">
                        {item.title}
                      </p>
                      {item.dueAt ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Hạn: {new Date(item.dueAt).toLocaleString('vi-VN')}
                        </p>
                      ) : null}
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function LecturerRoleDashboard({ classes }: { classes: ClassWithDetailsDto[] }) {
  const openCount = classes.filter((c) => c.status === ClassStatus.OPEN).length;
  const closedCount = classes.filter((c) => c.status === ClassStatus.CLOSED).length;
  const totalStudents = classes.reduce((sum, c) => sum + c.enrolledCount, 0);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đang giảng dạy</span>
            <GraduationCap className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{openCount}</p>
          <p className="mt-1 text-xs text-slate-500">Tổng số {classes.length} lớp phụ trách</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng sinh viên</span>
            <Users className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalStudents}</p>
          <p className="mt-1 text-xs text-slate-500">Sinh viên đang theo học các lớp</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đã đóng</span>
            <Lock className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{closedCount}</p>
          <p className="mt-1 text-xs text-slate-500">Lớp đã chốt điểm &amp; khóa sổ</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Lớp học phần phụ trách</h3>
            <p className="text-xs text-slate-500">
              Truy cập nhanh quản lý Quiz, bài tập, tài liệu và theo dõi tiến độ lớp
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/lecturer/progress"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-ptit-red-700" />
              <span>Tiến độ lớp học</span>
            </Link>
            <Link
              href="/lecturer/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
            >
              <span>Tất cả lớp</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {classes.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Chưa có lớp giảng dạy nào được phân công"
              description="Liên hệ NV Giáo vụ để được gán lớp học phần."
              icon={<GraduationCap className="h-6 w-6" />}
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {classes.slice(0, 6).map((cls) => (
              <div
                key={cls.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {cls.code}
                    </span>
                    <StatusBadge
                      tone={cls.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
                      withDot
                      label={cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                    />
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-slate-900">{cls.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {cls.courseTitle} · {cls.enrolledCount}/{cls.maxStudents} sinh viên
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Link
                    href={`/lecturer/classes/${cls.id}/quizzes`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-ptit-red-200 hover:bg-ptit-red-50 hover:text-ptit-red-800"
                  >
                    Quiz
                  </Link>
                  <Link
                    href={`/lecturer/classes/${cls.id}/assignments`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-ptit-red-200 hover:bg-ptit-red-50 hover:text-ptit-red-800"
                  >
                    Bài tập
                  </Link>
                  <Link
                    href={`/lecturer/classes/${cls.id}/materials`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-ptit-red-200 hover:bg-ptit-red-50 hover:text-ptit-red-800"
                  >
                    Tài liệu
                  </Link>
                  <Link
                    href={`/lecturer/progress?classId=${encodeURIComponent(cls.id)}`}
                    className="rounded-lg bg-ptit-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-ptit-red-800"
                  >
                    Tiến độ
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function ContentManagerRoleDashboard({ courses }: { courses: CourseEntity[] }) {
  const publishedCount = courses.filter(
    (c) => c.status === CourseStatus.PUBLISHED,
  ).length;
  const draftCount = courses.filter((c) => c.status === CourseStatus.DRAFT).length;
  const totalChapters = courses.reduce((sum, c) => sum + c.chapters.length, 0);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng khóa học</span>
            <FolderKanban className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{courses.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Đã xuất bản</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{publishedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Bản nháp</span>
            <Layers className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{draftCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng chương học</span>
            <BookOpen className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalChapters}</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Kho khóa học &amp; Học liệu</h3>
            <p className="text-xs text-slate-500">
              Chọn khóa học để biên tập chương, bài học, video và tài liệu
            </p>
          </div>
          <Link
            href="/content/courses"
            className="inline-flex items-center gap-1 rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800"
          >
            <span>Quản lý khóa học</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {courses.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Chưa có khóa học nào"
              description="Tạo khóa học mới trong Kho khóa học & Học liệu."
              icon={<FolderKanban className="h-6 w-6" />}
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {courses.slice(0, 6).map((course) => (
              <Link
                key={course.id}
                href={`/content/courses/${course.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-ptit-red-300 hover:bg-ptit-red-50/30"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {course.code}
                    </span>
                    <StatusBadge
                      tone={course.status === CourseStatus.PUBLISHED ? 'success' : 'warning'}
                      label={course.status === CourseStatus.PUBLISHED ? 'Đã xuất bản' : 'Bản nháp'}
                    />
                  </div>
                  <h4 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                    {course.title}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {course.chapters.length} chương
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function AcademicStaffRoleDashboard({ classes }: { classes: ClassWithDetailsDto[] }) {
  const openCount = classes.filter((c) => c.status === ClassStatus.OPEN).length;
  const closedCount = classes.filter((c) => c.status === ClassStatus.CLOSED).length;
  const totalEnrolled = classes.reduce((sum, c) => sum + c.enrolledCount, 0);

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng lớp học phần</span>
            <FileSpreadsheet className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{classes.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đang mở</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{openCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đã đóng</span>
            <Lock className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{closedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng lượt ghi danh</span>
            <Users className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalEnrolled}</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Điều hành lớp học phần</h3>
            <p className="text-xs text-slate-500">
              Ghi danh sinh viên, theo dõi tiến độ và chốt điểm đóng lớp
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/academic/classes/closure"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ptit-red-200 bg-ptit-red-50 px-3 py-1.5 text-xs font-semibold text-ptit-red-800 hover:bg-ptit-red-100"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Đóng lớp &amp; Xuất điểm</span>
            </Link>
            <Link
              href="/academic/classes"
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ptit-red-800"
            >
              <span>Quản lý lớp học phần</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {classes.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Chưa có lớp học phần nào"
              description="Mở lớp học phần mới trong mục Quản lý lớp học phần."
              icon={<FileSpreadsheet className="h-6 w-6" />}
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {classes.slice(0, 6).map((cls) => (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {cls.code}
                    </span>
                    <StatusBadge
                      tone={cls.status === ClassStatus.CLOSED ? 'neutral' : 'success'}
                      label={cls.status === ClassStatus.CLOSED ? 'Đã đóng' : 'Đang mở'}
                    />
                  </div>
                  <h4 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                    {cls.name}
                  </h4>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    GV: {cls.lecturerName} · {cls.enrolledCount}/{cls.maxStudents} SV
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-1.5">
                  <Link
                    href={`/academic/classes/${cls.id}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Ghi danh
                  </Link>
                  <Link
                    href={`/academic/classes/closure?classId=${encodeURIComponent(cls.id)}`}
                    className="rounded-lg bg-ptit-red-700 px-3 py-1 text-center text-xs font-semibold text-white hover:bg-ptit-red-800"
                  >
                    Chốt điểm
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function AdminRoleDashboard({
  usersTotal,
  courses,
  classes,
  auditTotal,
  recentAudits,
}: {
  usersTotal: number;
  courses: CourseEntity[];
  classes: ClassWithDetailsDto[];
  auditTotal: number;
  recentAudits: AuditLogEntity[];
}) {
  const openClasses = classes.filter((c) => c.status === ClassStatus.OPEN).length;

  const adminActions = [
    {
      title: 'Quản lý người dùng',
      description: 'Tạo, chỉnh sửa, khóa/mở khóa tài khoản và phân quyền hệ thống.',
      href: '/admin/users',
      icon: Users,
    },
    {
      title: 'Kho khóa học & Học liệu',
      description: 'Quản lý danh mục khóa học, chương, bài giảng và học liệu.',
      href: '/content/courses',
      icon: FolderKanban,
    },
    {
      title: 'Quản lý lớp học phần',
      description: 'Mở lớp theo học kỳ, phân công giảng viên và quản lý ghi danh.',
      href: '/academic/classes',
      icon: FileSpreadsheet,
    },
    {
      title: 'Lớp giảng dạy & Học vụ',
      description: 'Kiểm tra danh sách lớp, Quiz, bài tập và tiến độ sinh viên.',
      href: '/lecturer/classes',
      icon: GraduationCap,
    },
    {
      title: 'Đóng lớp & Xuất điểm',
      description: 'Kiểm tra điều kiện hoàn tất, chốt sổ và xuất bảng điểm Excel.',
      href: '/academic/classes/closure',
      icon: Lock,
    },
    {
      title: 'Nhật ký kiểm toán',
      description: 'Theo dõi lịch sử thao tác quản trị, sửa điểm và đóng lớp.',
      href: '/admin/audit-logs',
      icon: Activity,
    },
  ];

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tài khoản hệ thống</span>
            <Users className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{usersTotal}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Khóa học</span>
            <FolderKanban className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{courses.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lớp đang mở</span>
            <FileSpreadsheet className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {openClasses}{' '}
            <span className="text-sm font-normal text-slate-500">/ {classes.length}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Bản ghi kiểm toán</span>
            <Activity className="h-4 w-4 text-ptit-red-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{auditTotal}</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h3 className="text-base font-bold text-slate-900">Chức năng quản trị</h3>
          <p className="text-xs text-slate-500">
            Các phân hệ được cấp quyền cho Quản trị viên hệ thống
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {adminActions.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 p-4 transition hover:border-ptit-red-300 hover:bg-ptit-red-50/30"
                >
                  <div>
                    <Icon className="h-4 w-4 text-ptit-red-700" />
                    <h4 className="mt-2 text-sm font-bold text-slate-900 group-hover:text-ptit-red-800">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {item.description}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700">
                    <span>Mở phân hệ</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Nhật ký gần đây</h3>
              <p className="text-xs text-slate-500">5 thao tác mới nhất được ghi nhận</p>
            </div>
            <Link
              href="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
            >
              <span>Xem đầy đủ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentAudits.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Chưa có nhật ký kiểm toán"
                description="Các thay đổi về tài khoản, đáp án, điểm số và đóng lớp sẽ hiển thị tại đây."
                icon={<Activity className="h-6 w-6" />}
              />
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {recentAudits.map((log) => (
                <div key={log.id} className="px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ptit-red-700">
                      {log.action}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    Người thực hiện: <strong>{log.actorUsername}</strong> · {log.targetType}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
