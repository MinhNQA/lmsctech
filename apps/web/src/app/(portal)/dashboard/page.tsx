'use client';

import {
  CollectionCounts,
  ROLE_LABELS,
  RuntimeMode,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  HardDrive,
  Layers,
  Lock,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Server,
  Sparkles,
  TrendingUp,
  UserCircle,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import React from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';

interface CollectionMeta {
  key: keyof CollectionCounts;
  label: string;
  phase: string;
}

const COLLECTION_ROWS: readonly CollectionMeta[] = [
  { key: 'users', label: 'Người dùng (users)', phase: 'Phase 2' },
  { key: 'courses', label: 'Khóa học mẫu (courses)', phase: 'Phase 3' },
  { key: 'classes', label: 'Lớp học phần (classes)', phase: 'Phase 3' },
  { key: 'enrollments', label: 'Ghi danh lớp (enrollments)', phase: 'Phase 3' },
  { key: 'video_progress', label: 'Tiến độ video (video_progress)', phase: 'Phase 3' },
  { key: 'quizzes', label: 'Bài kiểm tra (quizzes)', phase: 'Phase 4' },
  { key: 'quiz_attempts', label: 'Lượt làm bài (quiz_attempts)', phase: 'Phase 4' },
  { key: 'assignments', label: 'Bài tập tự luận (assignments)', phase: 'Phase 4' },
  { key: 'submissions', label: 'Bài nộp & điểm (submissions)', phase: 'Phase 4' },
  { key: 'audit_logs', label: 'Nhật ký kiểm toán (audit_logs)', phase: 'Phase 5' },
];

interface RoadmapScreen {
  code: string;
  title: string;
  role: UserRole | 'ALL';
  phase: 1 | 2 | 3 | 4 | 5;
  status: 'LIVE' | 'PLANNED';
  href?: string;
}

const ROADMAP_SCREENS: readonly RoadmapScreen[] = [
  { code: 'SCR-01', title: 'Đăng nhập & Khóa 5 lần sai', role: 'ALL', phase: 2, status: 'LIVE', href: '/auth/login' },
  { code: 'SCR-02', title: 'Hồ sơ cá nhân & Đổi mật khẩu', role: 'ALL', phase: 2, status: 'LIVE', href: '/profile' },
  { code: 'SCR-03', title: 'Quản trị tài khoản & Phân quyền (Admin)', role: UserRole.ADMIN, phase: 2, status: 'LIVE', href: '/admin/users' },
  { code: 'SCR-04', title: 'Quản lý Khóa học & Đề cương (QLND)', role: UserRole.CONTENT_MANAGER, phase: 3, status: 'LIVE', href: '/content/courses' },
  { code: 'SCR-05', title: 'Mở lớp học phần & Phân công Giảng viên', role: UserRole.ACADEMIC_STAFF, phase: 3, status: 'LIVE', href: '/academic/classes' },
  { code: 'SCR-06', title: 'Danh sách lớp học của Sinh viên', role: UserRole.STUDENT, phase: 3, status: 'LIVE', href: '/student/classes' },
  { code: 'SCR-07', title: 'Chi tiết lớp & Trình phát Video Gate 80%', role: UserRole.STUDENT, phase: 3, status: 'LIVE', href: '/student/classes' },
  { code: 'SCR-08', title: 'Danh sách lớp phụ trách & Tài liệu (Giảng viên)', role: UserRole.LECTURER, phase: 3, status: 'LIVE', href: '/lecturer/classes' },
  { code: 'SCR-09', title: 'Quản lý Quiz, Import CSV & Key-Edit BR-12', role: UserRole.LECTURER, phase: 4, status: 'LIVE', href: '/lecturer/classes' },
  { code: 'SCR-10', title: 'Xem trước Đề thi Quiz theo góc nhìn Sinh viên', role: UserRole.LECTURER, phase: 4, status: 'LIVE', href: '/lecturer/classes' },
  { code: 'SCR-11', title: 'Phòng thi trắc nghiệm (Server Timer & Auto-Save)', role: UserRole.STUDENT, phase: 4, status: 'LIVE', href: '/student/classes' },
  { code: 'SCR-12', title: 'Kết quả Quiz & Điểm cao nhất chính thức BR-09', role: UserRole.STUDENT, phase: 4, status: 'LIVE', href: '/student/classes' },
  { code: 'SCR-13', title: 'Quản lý Bài tập Tự luận lớp học phần', role: UserRole.LECTURER, phase: 4, status: 'LIVE', href: '/lecturer/classes' },
  { code: 'SCR-14', title: 'Chi tiết & Nộp Bài tập 1 lần (50MB, BR-19/20)', role: UserRole.STUDENT, phase: 4, status: 'LIVE', href: '/student/classes' },
  { code: 'SCR-15', title: 'Bảng Chấm điểm, Công bố & Lý do sửa điểm BR-23', role: UserRole.LECTURER, phase: 4, status: 'LIVE', href: '/lecturer/classes' },
  { code: 'SCR-16', title: 'Tiến độ học tập cá nhân (Sinh viên)', role: UserRole.STUDENT, phase: 5, status: 'LIVE', href: '/student/progress' },
  { code: 'SCR-17', title: 'Giám sát tiến độ lớp học (Giảng viên)', role: UserRole.LECTURER, phase: 5, status: 'LIVE', href: '/lecturer/progress' },
  { code: 'SCR-18', title: 'Chốt điểm & Đóng lớp học phần', role: UserRole.ACADEMIC_STAFF, phase: 5, status: 'LIVE', href: '/academic/classes/closure' },
  { code: 'SCR-19', title: 'Tra cứu Nhật ký kiểm toán (Audit Log)', role: UserRole.ADMIN, phase: 5, status: 'LIVE', href: '/admin/audit-logs' },
];

interface QuickActionCard {
  code: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getRoleQuickActions(role: UserRole): QuickActionCard[] {
  switch (role) {
    case UserRole.STUDENT:
      return [
        {
          code: 'SCR-06 / SCR-07',
          title: 'Lớp học của tôi & Trình phát Video Gate 80%',
          description:
            'Xem danh sách lớp đã ghi danh, học theo chương/bài và theo dõi tiến độ mở khóa Quiz.',
          href: '/student/classes',
          cta: 'Mở lớp học của tôi',
          icon: BookOpen,
        },
        {
          code: 'SCR-11 / SCR-12 / SCR-14',
          title: 'Làm bài Quiz & Nộp Bài tập Tự luận',
          description:
            'Mở lớp học phần để làm Quiz sau khi đạt Video Gate 80%, xem điểm cao nhất và nộp bài tập.',
          href: '/student/classes',
          cta: 'Vào không gian học & thi',
          icon: PlayCircle,
        },
        {
          code: 'SCR-16',
          title: 'Tiến độ học tập & Điểm tạm tính',
          description:
            'Theo dõi % video toàn khóa, trạng thái Video Gate, điểm Quiz/Bài tập và danh sách đầu việc chờ.',
          href: '/student/progress',
          cta: 'Xem tiến độ học tập',
          icon: TrendingUp,
        },
      ];
    case UserRole.LECTURER:
      return [
        {
          code: 'SCR-08',
          title: 'Lớp giảng dạy được phân công',
          description:
            'Quản lý các lớp học phần đang phụ trách và kiểm tra nội dung bài giảng.',
          href: '/lecturer/classes',
          cta: 'Xem lớp giảng dạy',
          icon: GraduationCap,
        },
        {
          code: 'SCR-09 / SCR-13 / SCR-15',
          title: 'Quản lý Quiz, Bài tập & Chấm điểm',
          description:
            'Soạn câu hỏi Quiz, Import CSV, giao bài tập tự luận, chấm điểm 0–10 và công bố điểm.',
          href: '/lecturer/classes',
          cta: 'Mở lớp giảng dạy',
          icon: FolderKanban,
        },
        {
          code: 'SCR-17 / SCR-18',
          title: 'Giám sát Tiến độ & Phổ điểm lớp',
          description:
            'Xem biểu đồ phổ điểm, lọc sinh viên chậm tiến độ và xem trước điều kiện đóng lớp BR-24.',
          href: '/lecturer/progress',
          cta: 'Giám sát tiến độ lớp',
          icon: BarChart3,
        },
      ];
    case UserRole.CONTENT_MANAGER:
      return [
        {
          code: 'SCR-04',
          title: 'Kho Khóa học & Biên tập Đề cương',
          description:
            'Tạo khóa học mới, sắp xếp Chương/Bài học, gắn Video bài giảng và học liệu.',
          href: '/content/courses',
          cta: 'Mở Kho khóa học',
          icon: FolderKanban,
        },
      ];
    case UserRole.ACADEMIC_STAFF:
      return [
        {
          code: 'SCR-05',
          title: 'Quản lý Lớp học phần & Phân công Giảng viên',
          description:
            'Mở lớp học phần theo học kỳ, gán giảng viên phụ trách và kiểm soát sĩ số.',
          href: '/academic/classes',
          cta: 'Quản lý lớp học phần',
          icon: FileSpreadsheet,
        },
        {
          code: 'SCR-18',
          title: 'Chốt điểm, Đóng lớp & Xuất Excel (.xlsx)',
          description:
            'Kiểm tra điều kiện BR-24, khóa vĩnh viễn lớp học phần (BR-25), xuất Excel và in PDF.',
          href: '/academic/classes/closure',
          cta: 'Đóng lớp & Xuất điểm',
          icon: Lock,
        },
      ];
    case UserRole.ADMIN:
      return [
        {
          code: 'SCR-03',
          title: 'Quản trị Người dùng & RBAC',
          description:
            'Quản lý tài khoản, khóa/mở khóa, đặt lại mật khẩu và Import CSV.',
          href: '/admin/users',
          cta: 'Mở Quản lý người dùng',
          icon: Users,
        },
        {
          code: 'SCR-18',
          title: 'Đóng lớp & Xuất Bảng điểm (.xlsx)',
          description:
            'Kiểm tra điều kiện chốt điểm BR-24, đóng lớp học phần và xuất báo cáo Excel/PDF.',
          href: '/academic/classes/closure',
          cta: 'Đóng lớp & Xuất điểm',
          icon: Lock,
        },
        {
          code: 'SCR-19',
          title: 'Nhật ký Kiểm toán (Audit Log)',
          description:
            'Tra cứu bất biến (chỉ đọc — NFR-SEC-07) mọi thao tác quản trị, sửa đáp án, sửa điểm và đóng lớp.',
          href: '/admin/audit-logs',
          cta: 'Mở Nhật ký kiểm toán',
          icon: Activity,
        },
      ];
  }
}

export default function DashboardPage() {
  const {
    provider,
    systemState,
    localCounts,
    isLoading,
    isMutating,
    apiOnline,
    lastError,
    currentUser,
    refreshState,
    toggleDbMode,
    seedDemo,
    resetDemo,
  } = useDataProvider();

  const dbEnabled = systemState?.dbEnabled ?? false;
  const isDbFull = systemState?.runtimeMode === RuntimeMode.DB_FULL && dbEnabled;
  const backendCounts = systemState?.counts;
  const activeRole = currentUser?.role ?? UserRole.STUDENT;
  const roleQuickActions = getRoleQuickActions(activeRole);

  const totalBackendRecords = backendCounts
    ? Object.values(backendCounts).reduce((sum, count) => sum + count, 0)
    : 0;
  const totalLocalRecords = Object.values(localCounts).reduce(
    (sum, count) => sum + count,
    0,
  );

  return (
    <div className="space-y-6">
      {/* Authenticated User Summary Card */}
      {currentUser ? (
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
                  <StatusBadge
                    tone="ptit"
                    label={ROLE_LABELS[currentUser.role]}
                  />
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
                  Tài khoản: <code className="font-mono font-semibold">{currentUser.username}</code>
                  {' · '}
                  Email: <span>{currentUser.email}</span>
                  {currentUser.studentCode ? (
                    <>
                      {' · '}
                      Mã SV: <code className="font-mono font-semibold">{currentUser.studentCode}</code>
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
              {currentUser.role === UserRole.ADMIN ? (
                <Link
                  href="/admin/users"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-ptit-red-800"
                >
                  <Users className="h-4 w-4" />
                  <span>Quản trị người dùng (SCR-03)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Role-Tailored Phase 3 Quick Actions */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tác vụ nhanh theo vai trò ({ROLE_LABELS[activeRole]})
            </h2>
            <p className="text-xs text-slate-500">
              Truy cập nhanh toàn bộ các màn hình nghiệp vụ v0.1 dành cho bạn.
            </p>
          </div>
          <StatusBadge tone="success" withDot label="19/19 màn hình Live (v0.1 Complete)" />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roleQuickActions.map((action, idx) => {
            const Icon = action.icon;
            return (
              <Link
                key={`${action.code}-${idx}`}
                href={action.href}
                className="group flex flex-col justify-between rounded-xl border border-ptit-red-200 bg-ptit-red-50/30 p-4 transition hover:border-ptit-red-400 hover:bg-white hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-ptit-red-700 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {action.code}
                    </span>
                    <Icon className="h-4 w-4 text-ptit-red-700" />
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900 group-hover:text-ptit-red-800">
                    {action.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {action.description}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700">
                  <span>{action.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Top status summary cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Trạng thái Cơ sở dữ liệu
            </span>
            <Database className="h-4 w-4 text-ptit-red-700" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900">
              DB: {dbEnabled ? 'ON' : 'OFF'}
            </span>
            <StatusBadge
              tone={systemState?.dbConnected ? 'success' : 'warning'}
              label={systemState?.dbConnected ? 'Đã kết nối' : 'Chưa kết nối DB'}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Adapter: <code className="font-mono">{provider.mode}</code>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Chế độ vận hành (Runtime Mode)
            </span>
            <Layers className="h-4 w-4 text-ptit-red-700" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900">
              {isDbFull ? 'DB+FE+BE' : 'LocalStorage+BE'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Phiên bản trạng thái:{' '}
            <span className="font-semibold">v{systemState?.stateVersion ?? 0}</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Kết nối Máy chủ API
            </span>
            <Server className="h-4 w-4 text-ptit-red-700" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900">
              {apiOnline ? 'Online' : 'Offline'}
            </span>
            <StatusBadge
              tone={systemState?.seeded ? 'success' : 'neutral'}
              label={systemState?.seeded ? 'Đã nạp Seed' : 'Chưa Seed'}
            />
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-500">
            Cập nhật:{' '}
            {systemState?.lastUpdatedAt
              ? new Date(systemState.lastUpdatedAt).toLocaleString('vi-VN')
              : 'Chưa có dữ liệu'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Tổng bản ghi (BE / Local)
            </span>
            <HardDrive className="h-4 w-4 text-ptit-red-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-bold text-slate-900">
              {totalBackendRecords}
            </span>
            <span className="text-sm text-slate-400">/</span>
            <span className="text-base font-semibold text-ptit-red-700">
              {totalLocalRecords} local
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Vai trò hiện tại: <strong>{ROLE_LABELS[activeRole]}</strong>
          </p>
        </div>
      </section>

      {/* Interactive Dual-Mode Control Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Thao tác kiểm thử Dual-Mode &amp; Đồng bộ Snapshot
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Chuyển đổi giữa <code>DB+FE+BE</code> và <code>LocalStorage+BE</code>,
              nạp dữ liệu mẫu hoặc khôi phục trạng thái rỗng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void toggleDbMode(!dbEnabled)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Database className="h-4 w-4 text-ptit-red-700" />
              <span>{dbEnabled ? 'Tắt DB (Về Hybrid)' : 'Bật DB (DB+FE+BE)'}</span>
            </button>

            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void seedDemo()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>Seed Demo</span>
            </button>

            <button
              type="button"
              disabled={isMutating || !apiOnline}
              onClick={() => void resetDemo()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Demo</span>
            </button>

            <button
              type="button"
              disabled={isLoading || isMutating}
              onClick={() => void refreshState()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {lastError ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <strong>Lưu ý kết nối:</strong> {lastError}
          </div>
        ) : null}
      </section>

      {/* Collection Counts Comparison Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Đối soát số lượng bản ghi (Backend vs LocalStorage)
            </h2>
            <p className="text-xs text-slate-500">
              Tiền tố khóa lưu trữ trình duyệt:{' '}
              <code className="font-mono text-ptit-red-700">lms_ctech_v01_*</code>
            </p>
          </div>
          <StatusBadge tone="ptit" label="10 bảng dữ liệu lõi" />
        </div>

        {!backendCounts && totalLocalRecords === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Chưa có dữ liệu thống kê"
              description="Khởi động Backend API hoặc nhấn Seed Demo để đồng bộ dữ liệu mẫu giữa máy chủ và LocalStorage."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Tập dữ liệu (Collection)</th>
                  <th className="px-5 py-3">Giai đoạn</th>
                  <th className="px-5 py-3 text-right">Backend API</th>
                  <th className="px-5 py-3 text-right">LocalStorage</th>
                  <th className="px-5 py-3 text-right">Trạng thái khớp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {COLLECTION_ROWS.map((row) => {
                  const beCount = backendCounts?.[row.key] ?? 0;
                  const lsCount = localCounts[row.key] ?? 0;
                  const inSync = beCount === lsCount;
                  return (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {row.label}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">{row.phase}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-slate-800">
                        {beCount}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-ptit-red-700">
                        {lsCount}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusBadge
                          tone={inSync ? 'success' : 'warning'}
                          label={inSync ? 'Đồng bộ' : 'Chênh lệch'}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 19-Screen Roadmap Grid */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lộ trình 19 Màn hình LMS CTech (SCR-01 → SCR-19)
            </h2>
            <p className="text-xs text-slate-500">
              Đang làm nổi bật các màn hình thuộc vai trò:{' '}
              <strong className="text-ptit-red-700">
                {ROLE_LABELS[activeRole]}
              </strong>
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Activity className="h-4 w-4 text-emerald-600" />
            <span>19/19 màn hình Live (v0.1 Complete): SCR-01 → SCR-19</span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ROADMAP_SCREENS.map((screen) => {
            const isHighlighted =
              screen.role === activeRole || screen.role === 'ALL';
            const isLive = screen.status === 'LIVE';
            const canOpen =
              isLive &&
              Boolean(screen.href) &&
              (screen.role !== UserRole.ADMIN || activeRole === UserRole.ADMIN);

            const cardBody = (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {screen.code}
                  </span>
                  <StatusBadge
                    tone={isLive ? 'success' : 'neutral'}
                    label={isLive ? `Phase ${screen.phase} Live` : `Phase ${screen.phase}`}
                  />
                </div>
                <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
                  {screen.title}
                </h3>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {screen.role === 'ALL'
                      ? 'Tất cả vai trò'
                      : ROLE_LABELS[screen.role]}
                  </span>
                  {isLive ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {canOpen ? 'Mở màn hình' : 'Sẵn sàng'}
                    </span>
                  ) : null}
                </div>
              </>
            );

            const baseClass = `flex flex-col justify-between rounded-xl border p-3.5 transition ${
              isHighlighted
                ? 'border-ptit-red-200 bg-ptit-red-50/40'
                : 'border-slate-200 bg-white'
            }`;

            if (canOpen && screen.href) {
              return (
                <Link
                  key={screen.code}
                  href={screen.href}
                  className={`${baseClass} hover:border-ptit-red-400 hover:shadow-sm`}
                >
                  {cardBody}
                </Link>
              );
            }

            return (
              <div key={screen.code} className={baseClass}>
                {cardBody}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
