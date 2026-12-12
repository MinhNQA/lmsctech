'use client';

import { ROLE_LABELS, UserRole } from '@lms/shared';
import {
  Activity,
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  TrendingUp,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { StatusBadge } from './StatusBadge';
import { useToast } from './ToastProvider';

interface NavItem {
  id: string;
  label: string;
  href: string;
  phase: 1 | 2 | 3 | 4 | 5;
  icon: React.ComponentType<{ className?: string }>;
  screenCode: string;
  adminOnly?: boolean;
}

interface NavGroup {
  roleLabel: string;
  role?: UserRole;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    roleLabel: 'Tổng quan & Cá nhân',
    items: [
      {
        id: 'dashboard',
        label: 'Bảng điều khiển',
        href: '/dashboard',
        phase: 1,
        icon: LayoutDashboard,
        screenCode: 'PHASE-1',
      },
      {
        id: 'profile',
        label: 'Hồ sơ & Mật khẩu',
        href: '/profile',
        phase: 2,
        icon: UserCircle,
        screenCode: 'SCR-02',
      },
    ],
  },
  {
    roleLabel: 'Sinh viên',
    role: UserRole.STUDENT,
    items: [
      {
        id: 'student-classes',
        label: 'Lớp học của tôi',
        href: '/student/classes',
        phase: 3,
        icon: BookOpen,
        screenCode: 'SCR-06',
      },
      {
        id: 'student-progress',
        label: 'Tiến độ học tập',
        href: '/student/progress',
        phase: 5,
        icon: TrendingUp,
        screenCode: 'SCR-16',
      },
    ],
  },
  {
    roleLabel: 'Giảng viên',
    role: UserRole.LECTURER,
    items: [
      {
        id: 'lecturer-classes',
        label: 'Lớp giảng dạy',
        href: '/lecturer/classes',
        phase: 3,
        icon: GraduationCap,
        screenCode: 'SCR-08',
      },
      {
        id: 'lecturer-progress',
        label: 'Tiến độ lớp học',
        href: '/lecturer/progress',
        phase: 5,
        icon: BarChart3,
        screenCode: 'SCR-17',
      },
    ],
  },
  {
    roleLabel: 'NV Quản lý nội dung',
    role: UserRole.CONTENT_MANAGER,
    items: [
      {
        id: 'content-courses',
        label: 'Kho khóa học & Học liệu',
        href: '/content/courses',
        phase: 3,
        icon: FolderKanban,
        screenCode: 'SCR-04',
      },
    ],
  },
  {
    roleLabel: 'NV Giáo vụ',
    role: UserRole.ACADEMIC_STAFF,
    items: [
      {
        id: 'academic-classes',
        label: 'Quản lý lớp học phần',
        href: '/academic/classes',
        phase: 3,
        icon: FileSpreadsheet,
        screenCode: 'SCR-05',
      },
      {
        id: 'academic-closure',
        label: 'Đóng lớp & Xuất điểm',
        href: '/academic/classes/closure',
        phase: 5,
        icon: Lock,
        screenCode: 'SCR-18',
      },
    ],
  },
  {
    roleLabel: 'Quản trị viên (Admin)',
    role: UserRole.ADMIN,
    items: [
      {
        id: 'admin-users',
        label: 'Quản lý người dùng',
        href: '/admin/users',
        phase: 2,
        icon: Users,
        screenCode: 'SCR-03',
        adminOnly: true,
      },
      {
        id: 'admin-audit',
        label: 'Nhật ký kiểm toán',
        href: '/admin/audit-logs',
        phase: 5,
        icon: Activity,
        screenCode: 'SCR-19',
        adminOnly: true,
      },
    ],
  },
];

function getHeaderTitle(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith('/profile')) {
    return {
      title: 'Hồ sơ cá nhân & Đổi mật khẩu (SCR-02)',
      subtitle: 'Cập nhật thông tin liên hệ và quản lý bảo mật tài khoản',
    };
  }
  if (pathname.startsWith('/admin/users')) {
    return {
      title: 'Quản trị Tài khoản & Phân quyền (SCR-03)',
      subtitle: 'Tạo, chỉnh sửa, khóa/mở khóa, đặt lại mật khẩu và Import CSV hàng loạt',
    };
  }
  if (pathname.startsWith('/admin/audit-logs')) {
    return {
      title: 'Nhật ký Kiểm toán Hệ thống — Chỉ đọc (SCR-19)',
      subtitle:
        'Tra cứu lịch sử thao tác nhạy cảm bất biến (NFR-SEC-07) · Không cho phép sửa/xóa',
    };
  }
  if (pathname.startsWith('/content/courses/')) {
    return {
      title: 'Biên tập Đề cương & Học liệu Khóa học (SCR-04)',
      subtitle: 'Quản lý cấu trúc Chương → Bài học → Video / Tài liệu và sắp xếp thứ tự',
    };
  }
  if (pathname.startsWith('/content/courses')) {
    return {
      title: 'Kho Khóa học & Học liệu (SCR-04)',
      subtitle: 'Tạo lập, biên tập và xuất bản khóa học mẫu dùng chung toàn hệ thống',
    };
  }
  if (pathname.startsWith('/academic/classes/closure')) {
    return {
      title: 'Kiểm tra Điều kiện, Chốt điểm & Đóng lớp (SCR-18)',
      subtitle:
        'Kiểm soát quy tắc BR-24, khóa dữ liệu BR-25, xuất bảng điểm Excel (.xlsx) và in PDF',
    };
  }
  if (pathname.startsWith('/academic/classes/')) {
    return {
      title: 'Chi tiết Lớp học phần & Ghi danh Sinh viên (SCR-05)',
      subtitle: 'Ghi danh từng sinh viên và Import CSV hàng loạt có kiểm tra Dry-Run',
    };
  }
  if (pathname.startsWith('/academic/classes')) {
    return {
      title: 'Quản lý Lớp học phần & Phân công Giảng viên (SCR-05)',
      subtitle: 'Mở lớp học phần theo học kỳ, gán giảng viên và kiểm soát sĩ số',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/attempt/.test(pathname)) {
    return {
      title: 'Phòng thi Trắc nghiệm Trực tuyến (SCR-11)',
      subtitle:
        'Đồng hồ đếm ngược đồng bộ máy chủ · Tự động lưu nháp an toàn khi mất kết nối',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/results/.test(pathname)) {
    return {
      title: 'Kết quả & Giải thích Bài kiểm tra (SCR-12)',
      subtitle:
        'Điểm cao nhất chính thức (BR-09) và chi tiết đáp án theo chính sách đề thi',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes/.test(pathname)) {
    return {
      title: 'Bài kiểm tra Trắc nghiệm (SCR-11 / SCR-12)',
      subtitle: 'Làm bài và xem kết quả các bài kiểm tra trong lớp học phần',
    };
  }
  if (/^\/student\/classes\/[^/]+\/assignments/.test(pathname)) {
    return {
      title: 'Chi tiết & Nộp Bài tập Tự luận (SCR-14)',
      subtitle:
        'Nộp tệp duy nhất trước hạn chót (BR-19 / BR-20) và theo dõi điểm đã công bố',
    };
  }
  if (/^\/student\/classes\/[^/]+\/learn/.test(pathname)) {
    return {
      title: 'Không gian Học tập & Video Gate 80% (SCR-07)',
      subtitle: 'Theo dõi tiến độ xem video theo đoạn gộp, mở khóa Quiz và tải tài liệu',
    };
  }
  if (pathname.startsWith('/student/progress')) {
    return {
      title: 'Tiến độ Học tập Cá nhân & Điểm Tạm tính (SCR-16)',
      subtitle:
        'Tổng hợp % video, trạng thái Video Gate 80%, điểm Quiz, Bài tập và danh sách việc cần làm',
    };
  }
  if (pathname.startsWith('/student/classes')) {
    return {
      title: 'Lớp học của tôi (SCR-06)',
      subtitle: 'Danh sách lớp học phần đã ghi danh và tiến độ hoàn thành video',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/quizzes\/[^/]+\/preview/.test(pathname)) {
    return {
      title: 'Xem trước Đề thi Quiz (SCR-10)',
      subtitle:
        'Kiểm tra hiển thị đề thi theo góc nhìn sinh viên kèm đáp án đúng và giải thích',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/quizzes/.test(pathname)) {
    return {
      title: 'Quản lý Quiz & Ngân hàng Câu hỏi (SCR-09)',
      subtitle:
        'Soạn thảo câu hỏi, Import CSV, xuất bản, nhân bản và cấp thêm lượt làm bài',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/assignments\/[^/]+\/grade/.test(pathname)) {
    return {
      title: 'Bảng Chấm điểm Bài tập & Công bố Điểm (SCR-15)',
      subtitle:
        'Tải bài nộp, chấm điểm 0–10 hoặc Vắng, lưu nháp, công bố điểm và nhật ký sửa điểm',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/assignments/.test(pathname)) {
    return {
      title: 'Quản lý Bài tập Tự luận (SCR-13)',
      subtitle:
        'Tạo lập, chỉnh sửa bài tập theo hạn nộp và theo dõi tình hình nộp bài của lớp',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/materials/.test(pathname)) {
    return {
      title: 'Tài liệu Bổ trợ Lớp học phần (SCR-08)',
      subtitle: 'Tải lên tài liệu bổ sung theo định mức 500MB của lớp học phần',
    };
  }
  if (pathname.startsWith('/lecturer/progress')) {
    return {
      title: 'Giám sát Tiến độ & Phổ điểm Lớp học (SCR-17)',
      subtitle:
        'Theo dõi tỷ lệ hoàn thành video, biểu đồ phân phối điểm và chi tiết từng sinh viên',
    };
  }
  if (pathname.startsWith('/lecturer/classes')) {
    return {
      title: 'Lớp giảng dạy (SCR-08)',
      subtitle: 'Danh sách lớp phụ trách, quản lý tài liệu bổ trợ và xem trước bài giảng',
    };
  }
  return {
    title: 'Bảng điều khiển Hệ thống & Dual-Mode',
    subtitle: 'Nền tảng LMS CTech v0.1 · Cổng Học tập Trực tuyến',
  };
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const {
    currentUser,
    isAuthenticated,
    authLoading,
    apiOnline,
    systemState,
    logout,
  } = useDataProvider();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace('/auth/login');
    }
  }, [authLoading, isAuthenticated, router]);

  const handleRestrictedAdminClick = (item: NavItem) => {
    toast.warning(
      `Chỉ Quản trị viên (Admin) mới có quyền truy cập ${item.screenCode} (${item.label}).`,
      'Giới hạn phân quyền RBAC',
    );
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setMobileMenuOpen(false);
    router.replace('/auth/login');
  };

  if (authLoading || !isAuthenticated || !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex max-w-sm flex-col items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-ptit-red-50 text-ptit-red-700">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            {authLoading ? 'Đang khôi phục phiên đăng nhập...' : 'Chưa xác thực'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {authLoading
              ? 'Hệ thống đang kiểm tra mã phiên JWT và đồng bộ trạng thái dữ liệu.'
              : 'Đang chuyển hướng bạn tới cổng đăng nhập LMS CTech (SCR-01)...'}
          </p>
        </div>
      </div>
    );
  }

  const activeRole = currentUser.role;
  const headerInfo = getHeaderTitle(pathname);
  const isExamFocusMode = /^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/attempt\/?$/.test(
    pathname,
  );

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-ptit-red-800 bg-ptit-red-800 px-4 text-white">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 overflow-hidden"
          onClick={() => isMobile && setMobileMenuOpen(false)}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white font-bold text-ptit-red-700 shadow-sm">
            CT
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight">LMS CTech</p>
              <p className="truncate text-[11px] text-ptit-red-100">
                Cổng Học tập Trực tuyến
              </p>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
            className="rounded-md p-1.5 text-ptit-red-100 hover:bg-ptit-red-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      {/* Navigation groups */}
      <nav
        aria-label="Điều hướng chính"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {NAV_GROUPS.map((group) => {
          const isHighlightedRole = group.role === activeRole;
          return (
            <div key={group.roleLabel}>
              {(!sidebarCollapsed || isMobile) && (
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wider ${
                      isHighlightedRole ? 'text-ptit-red-700' : 'text-slate-400'
                    }`}
                  >
                    {group.roleLabel}
                  </span>
                  {isHighlightedRole ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-ptit-red-600" />
                  ) : null}
                </div>
              )}

              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href !== '/dashboard' &&
                      pathname.startsWith(`${item.href}/`) &&
                      !(
                        item.href === '/academic/classes' &&
                        pathname.startsWith('/academic/classes/closure')
                      ));
                  const isPhaseReady = item.phase <= 5;
                  const isBlockedAdmin =
                    Boolean(item.adminOnly) && activeRole !== UserRole.ADMIN;
                  const isMyRoleItem =
                    group.role === activeRole ||
                    (activeRole === UserRole.ADMIN && item.phase >= 3);

                  if (isPhaseReady && !isBlockedAdmin) {
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => isMobile && setMobileMenuOpen(false)}
                          className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                            isActive
                              ? 'bg-ptit-red-700 text-white shadow-sm'
                              : isMyRoleItem
                                ? 'bg-ptit-red-50/40 text-slate-800 hover:bg-ptit-red-50 hover:text-ptit-red-800'
                                : 'text-slate-700 hover:bg-ptit-red-50 hover:text-ptit-red-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 overflow-hidden">
                            <Icon className="h-4 w-4 shrink-0" />
                            {(!sidebarCollapsed || isMobile) && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {(!sidebarCollapsed || isMobile) && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : isMyRoleItem
                                    ? 'bg-ptit-red-100 text-ptit-red-800'
                                    : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {isMyRoleItem && group.role === activeRole ? 'Chính' : 'Live'}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  }

                  if (isBlockedAdmin) {
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleRestrictedAdminClick(item)}
                          title={`${item.label} — Chỉ dành cho Admin`}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                        >
                          <span className="flex items-center gap-2.5 overflow-hidden">
                            <Icon className="h-4 w-4 shrink-0" />
                            {(!sidebarCollapsed || isMobile) && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {(!sidebarCollapsed || isMobile) && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                              Admin
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  }

                  return (
                    <li key={item.id}>
                      <span
                        title={`${item.label} (Phase ${item.phase})`}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm font-medium text-slate-400"
                      >
                        <span className="flex items-center gap-2.5 overflow-hidden">
                          <Icon className="h-4 w-4 shrink-0" />
                          {(!sidebarCollapsed || isMobile) && (
                            <span className="truncate">{item.label}</span>
                          )}
                        </span>
                        {(!sidebarCollapsed || isMobile) && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            P{item.phase}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Sidebar footer: profile & logout */}
      <div className="shrink-0 space-y-2 border-t border-slate-200 p-3">
        {(!sidebarCollapsed || isMobile) && (
          <Link
            href="/profile"
            onClick={() => isMobile && setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 transition hover:border-ptit-red-200 hover:bg-ptit-red-50/50"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ptit-red-700 text-xs font-bold text-white">
              {currentUser.fullName.trim().slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">
                {currentUser.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {ROLE_LABELS[activeRole]}
              </p>
            </div>
          </Link>
        )}

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 print:h-auto print:overflow-visible">
      {/* Desktop sidebar (hidden in SCR-11 distraction-free exam mode) */}
      {!isExamFocusMode ? (
        <aside
          className={`hidden h-full shrink-0 overflow-hidden border-r border-slate-200 bg-white transition-all duration-200 lg:block print:hidden ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          {renderNavContent(false)}
        </aside>
      ) : null}

      {/* Mobile slide-over drawer */}
      {!isExamFocusMode && mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-full bg-white shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main content area */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
        <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            {!isExamFocusMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Mở menu điều hướng"
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setSidebarCollapsed((prev) => !prev)}
                  aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                  className="hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:inline-flex"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
              </>
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ptit-red-700 font-bold text-white shadow-sm">
                CT
              </div>
            )}

            <div>
              <h1 className="text-sm font-semibold text-slate-900 sm:text-base">
                {headerInfo.title}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                {headerInfo.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <StatusBadge
              tone={apiOnline ? 'success' : 'danger'}
              withDot
              label={apiOnline ? 'API Kết nối' : 'API Ngoại tuyến'}
              className="hidden sm:inline-flex"
            />
            {isExamFocusMode ? (
              <div className="flex items-center gap-1.5 rounded-full border border-ptit-red-200 bg-ptit-red-50 px-3 py-1 text-xs font-semibold text-ptit-red-800">
                <ShieldCheck className="h-3.5 w-3.5 text-ptit-red-700" />
                <span className="max-w-[140px] truncate">{currentUser.fullName}</span>
                <span className="hidden text-ptit-red-600 sm:inline">
                  · Chế độ làm bài
                </span>
              </div>
            ) : (
              <>
                <Link
                  href="/profile"
                  title="Xem hồ sơ cá nhân (SCR-02)"
                  className="flex items-center gap-1.5 rounded-full border border-ptit-red-200 bg-ptit-red-50 px-3 py-1 text-xs font-semibold text-ptit-red-800 transition hover:bg-ptit-red-100"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-ptit-red-700" />
                  <span className="max-w-[120px] truncate">{currentUser.fullName}</span>
                  <span className="hidden text-ptit-red-600 sm:inline">
                    · {ROLE_LABELS[activeRole]}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Đăng xuất"
                  className="hidden items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 md:inline-flex"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </>
            )}
            <span className="hidden rounded-md bg-slate-100 px-2 py-1 text-xs font-mono text-slate-600 xl:inline-block">
              v{systemState?.stateVersion ?? 0}
            </span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-20 sm:p-6 sm:pb-20 print:overflow-visible">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
