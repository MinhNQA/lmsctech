'use client';

import { ROLE_LABELS, UserRole } from '@lms/shared';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { StatusBadge } from './StatusBadge';

interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

function getNavItemsForRole(role: UserRole): NavItem[] {
  const base: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Tổng quan',
      href: '/dashboard',
      icon: LayoutDashboard,
      keywords: 'tong quan bang dieu khien dashboard',
    },
  ];

  switch (role) {
    case UserRole.STUDENT:
      return [
        ...base,
        {
          id: 'student-classes',
          label: 'Lớp học của tôi',
          href: '/student/classes',
          icon: BookOpen,
          keywords: 'lop hoc cua toi bai giang video bai tap kiem tra',
        },
        {
          id: 'student-progress',
          label: 'Tiến độ học tập',
          href: '/student/progress',
          icon: TrendingUp,
          keywords: 'tien do hoc tap diem tam tinh ket qua',
        },
        {
          id: 'profile',
          label: 'Hồ sơ & Cài đặt',
          href: '/profile',
          icon: UserCircle,
          keywords: 'ho so ca nhan doi mat khau cai dat',
        },
      ];

    case UserRole.LECTURER:
      return [
        ...base,
        {
          id: 'lecturer-classes',
          label: 'Lớp giảng dạy',
          href: '/lecturer/classes',
          icon: GraduationCap,
          keywords: 'lop giang day bai kiem tra bai tap tai lieu',
        },
        {
          id: 'lecturer-progress',
          label: 'Tiến độ & Phổ điểm',
          href: '/lecturer/progress',
          icon: BarChart3,
          keywords: 'tien do pho diem giam sat sinh vien',
        },
        {
          id: 'academic-closure',
          label: 'Đóng lớp & Xuất điểm',
          href: '/academic/classes/closure',
          icon: Lock,
          keywords: 'dong lop xuat diem excel',
        },
        {
          id: 'profile',
          label: 'Hồ sơ & Cài đặt',
          href: '/profile',
          icon: UserCircle,
          keywords: 'ho so ca nhan doi mat khau cai dat',
        },
      ];

    case UserRole.CONTENT_MANAGER:
      return [
        ...base,
        {
          id: 'content-courses',
          label: 'Kho khóa học',
          href: '/content/courses',
          icon: FolderKanban,
          keywords: 'kho khoa hoc hoc lieu de cuong bai giang',
        },
        {
          id: 'profile',
          label: 'Hồ sơ & Cài đặt',
          href: '/profile',
          icon: UserCircle,
          keywords: 'ho so ca nhan doi mat khau cai dat',
        },
      ];

    case UserRole.ACADEMIC_STAFF:
      return [
        ...base,
        {
          id: 'academic-classes',
          label: 'Quản lý lớp học phần',
          href: '/academic/classes',
          icon: FileSpreadsheet,
          keywords: 'quan ly lop hoc phan ghi danh phan cong giang vien',
        },
        {
          id: 'academic-closure',
          label: 'Đóng lớp & Xuất điểm',
          href: '/academic/classes/closure',
          icon: Lock,
          keywords: 'dong lop chot diem xuat bang diem',
        },
        {
          id: 'lecturer-progress',
          label: 'Giám sát tiến độ',
          href: '/lecturer/progress',
          icon: BarChart3,
          keywords: 'giam sat tien do lop hoc pho diem',
        },
        {
          id: 'profile',
          label: 'Hồ sơ & Cài đặt',
          href: '/profile',
          icon: UserCircle,
          keywords: 'ho so ca nhan doi mat khau cai dat',
        },
      ];

    case UserRole.ADMIN:
      return [
        ...base,
        {
          id: 'admin-users',
          label: 'Quản lý người dùng',
          href: '/admin/users',
          icon: Users,
          keywords: 'quan ly nguoi dung tai khoan phan quyen',
        },
        {
          id: 'content-courses',
          label: 'Kho khóa học',
          href: '/content/courses',
          icon: FolderKanban,
          keywords: 'kho khoa hoc hoc lieu',
        },
        {
          id: 'academic-classes',
          label: 'Quản lý lớp học phần',
          href: '/academic/classes',
          icon: FileSpreadsheet,
          keywords: 'quan ly lop hoc phan ghi danh',
        },
        {
          id: 'lecturer-progress',
          label: 'Giám sát tiến độ',
          href: '/lecturer/progress',
          icon: BarChart3,
          keywords: 'giam sat tien do pho diem',
        },
        {
          id: 'academic-closure',
          label: 'Đóng lớp & Xuất điểm',
          href: '/academic/classes/closure',
          icon: Lock,
          keywords: 'dong lop xuat diem',
        },
        {
          id: 'admin-audit',
          label: 'Nhật ký hệ thống',
          href: '/admin/audit-logs',
          icon: Activity,
          keywords: 'nhat ky he thong kiem toan lich su',
        },
        {
          id: 'profile',
          label: 'Hồ sơ & Cài đặt',
          href: '/profile',
          icon: UserCircle,
          keywords: 'ho so ca nhan doi mat khau cai dat',
        },
      ];
  }
}

function getHeaderTitle(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith('/profile')) {
    return {
      title: 'Hồ sơ cá nhân & Mật khẩu',
      subtitle: 'Cập nhật thông tin liên hệ và bảo mật tài khoản',
    };
  }
  if (pathname.startsWith('/admin/users')) {
    return {
      title: 'Quản lý người dùng & Phân quyền',
      subtitle: 'Tạo, chỉnh sửa, khóa mở tài khoản và nhập danh sách hàng loạt',
    };
  }
  if (pathname.startsWith('/admin/audit-logs')) {
    return {
      title: 'Nhật ký hệ thống',
      subtitle: 'Tra cứu lịch sử thao tác nhạy cảm (chỉ đọc)',
    };
  }
  if (pathname.startsWith('/content/courses/')) {
    return {
      title: 'Biên tập Đề cương & Học liệu',
      subtitle: 'Quản lý cấu trúc chương, bài học, video và tài liệu đính kèm',
    };
  }
  if (pathname.startsWith('/content/courses')) {
    return {
      title: 'Kho Khóa học & Học liệu',
      subtitle: 'Tạo lập, biên tập và xuất bản khóa học mẫu',
    };
  }
  if (pathname.startsWith('/academic/classes/closure')) {
    return {
      title: 'Kiểm tra điều kiện, Chốt điểm & Đóng lớp',
      subtitle: 'Kiểm soát hoàn tất chấm điểm, khóa lớp và xuất bảng điểm',
    };
  }
  if (pathname.startsWith('/academic/classes/')) {
    return {
      title: 'Chi tiết Lớp học phần & Ghi danh',
      subtitle: 'Ghi danh từng sinh viên hoặc nhập danh sách theo lớp',
    };
  }
  if (pathname.startsWith('/academic/classes')) {
    return {
      title: 'Quản lý Lớp học phần & Phân công',
      subtitle: 'Mở lớp theo học kỳ, gán giảng viên và kiểm soát sĩ số',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/attempt/.test(pathname)) {
    return {
      title: 'Phòng thi Trắc nghiệm Trực tuyến',
      subtitle: 'Đồng hồ đếm ngược đồng bộ máy chủ · Tự động lưu bài làm',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/results/.test(pathname)) {
    return {
      title: 'Kết quả Bài kiểm tra',
      subtitle: 'Điểm cao nhất chính thức và chi tiết đáp án',
    };
  }
  if (/^\/student\/classes\/[^/]+\/quizzes/.test(pathname)) {
    return {
      title: 'Bài kiểm tra Trắc nghiệm',
      subtitle: 'Làm bài và xem kết quả các bài kiểm tra',
    };
  }
  if (/^\/student\/classes\/[^/]+\/assignments/.test(pathname)) {
    return {
      title: 'Chi tiết & Nộp Bài tập Tự luận',
      subtitle: 'Nộp tệp bài làm trước hạn chót và theo dõi điểm số',
    };
  }
  if (/^\/student\/classes\/[^/]+\/learn/.test(pathname)) {
    return {
      title: 'Không gian Học tập',
      subtitle: 'Học theo chương bài, theo dõi tiến độ video và làm bài kiểm tra',
    };
  }
  if (pathname.startsWith('/student/progress')) {
    return {
      title: 'Tiến độ Học tập Cá nhân',
      subtitle: 'Theo dõi hoàn thành video, bài kiểm tra, bài tập và việc cần làm',
    };
  }
  if (pathname.startsWith('/student/classes')) {
    return {
      title: 'Lớp học của tôi',
      subtitle: 'Danh sách lớp học phần đã ghi danh và tiến độ học tập',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/quizzes\/[^/]+\/preview/.test(pathname)) {
    return {
      title: 'Xem trước Đề thi Trắc nghiệm',
      subtitle: 'Kiểm tra hiển thị đề thi kèm đáp án đúng và giải thích',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/quizzes/.test(pathname)) {
    return {
      title: 'Quản lý Bài kiểm tra & Câu hỏi',
      subtitle: 'Soạn thảo câu hỏi, nhập từ tệp, xuất bản và cấp thêm lượt',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/assignments\/[^/]+\/grade/.test(pathname)) {
    return {
      title: 'Bảng Chấm điểm Bài tập',
      subtitle: 'Xem bài nộp, chấm điểm, công bố điểm và lịch sử chỉnh sửa',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/assignments/.test(pathname)) {
    return {
      title: 'Quản lý Bài tập Tự luận',
      subtitle: 'Giao bài, theo dõi hạn nộp và tình hình nộp bài của lớp',
    };
  }
  if (/^\/lecturer\/classes\/[^/]+\/materials/.test(pathname)) {
    return {
      title: 'Tài liệu Bổ trợ Lớp học',
      subtitle: 'Quản lý tài liệu bổ sung theo định mức dung lượng của lớp',
    };
  }
  if (pathname.startsWith('/lecturer/progress')) {
    return {
      title: 'Tiến độ & Phổ điểm Lớp học',
      subtitle: 'Theo dõi tỷ lệ hoàn thành video, phổ điểm và chi tiết sinh viên',
    };
  }
  if (pathname.startsWith('/lecturer/classes')) {
    return {
      title: 'Lớp giảng dạy',
      subtitle: 'Danh sách lớp phụ trách, học liệu và đánh giá',
    };
  }
  return {
    title: 'Bảng điều khiển',
    subtitle: 'Không gian học tập và quản lý đào tạo trực tuyến',
  };
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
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
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const bellRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace('/auth/login');
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (event.key === 'Escape') {
        setSearchOpen(false);
        setBellOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(target)) {
        setBellOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const activeRole = currentUser?.role ?? UserRole.STUDENT;
  const navItems = useMemo(() => getNavItemsForRole(activeRole), [activeRole]);

  const matchedSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return navItems;
    }
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.includes(q),
    );
  }, [navItems, searchQuery]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    await logout();
    router.replace('/auth/login');
  };

  if (authLoading || !isAuthenticated || !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7FAF6] px-4">
        <div className="flex max-w-sm flex-col items-center rounded-2xl border border-brand-200 bg-white p-8 text-center shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            {authLoading ? 'Đang khôi phục phiên đăng nhập...' : 'Chưa xác thực'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {authLoading
              ? 'Hệ thống đang kiểm tra phiên làm việc và đồng bộ dữ liệu.'
              : 'Đang chuyển hướng bạn tới trang đăng nhập...'}
          </p>
        </div>
      </div>
    );
  }

  const headerInfo = getHeaderTitle(pathname);
  const isExamFocusMode = /^\/student\/classes\/[^/]+\/quizzes\/[^/]+\/attempt\/?$/.test(
    pathname,
  );
  const isDashboard = pathname === '/dashboard';

  const initials = currentUser.fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();

  const renderNavContent = (isMobile: boolean) => (
    <div className="relative flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-brand-100 px-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 overflow-hidden"
          onClick={() => isMobile && setMobileMenuOpen(false)}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm shadow-brand-600/20">
            CT
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                LMS CTech
              </p>
              <p className="truncate text-[11px] font-medium text-brand-700">
                Cổng học tập
              </p>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
            className="rounded-xl p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      {/* Seam collapse toggle button (Desktop) */}
      {!isMobile ? (
        <button
          type="button"
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          className="absolute -right-3 top-5 z-30 hidden h-6 w-6 items-center justify-center rounded-md border border-brand-200 bg-white text-slate-500 shadow-sm transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 lg:inline-flex"
        >
          {sidebarCollapsed ? (
            <ChevronsRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronsLeft className="h-3.5 w-3.5" />
          )}
        </button>
      ) : null}

      {/* Role label pill */}
      {(!sidebarCollapsed || isMobile) && (
        <div className="px-4 pt-4">
          <div className="flex items-center justify-between rounded-xl border border-sun-200 bg-sun-50 px-3 py-1.5 text-[11px] font-semibold text-sun-800">
            <span>Vai trò</span>
            <span>{ROLE_LABELS[activeRole]}</span>
          </div>
        </div>
      )}

      {/* Navigation items */}
      <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' &&
                pathname.startsWith(`${item.href}/`) &&
                !(
                  item.href === '/academic/classes' &&
                  pathname.startsWith('/academic/classes/closure')
                ));

            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  title={sidebarCollapsed && !isMobile ? item.label : undefined}
                  onClick={() => isMobile && setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                      : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800'
                  } ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''}`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {(!sidebarCollapsed || isMobile) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Sidebar footer */}
      <div className="space-y-2 border-t border-brand-100 p-3">
        {(!sidebarCollapsed || isMobile) && (
          <Link
            href="/profile"
            onClick={() => isMobile && setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 rounded-xl border border-brand-100 bg-brand-50/50 p-2.5 transition hover:border-brand-300 hover:bg-brand-50"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
              {initials || 'CT'}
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
          title="Đăng xuất"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7FAF6]">
      {/* Desktop sidebar */}
      {!isExamFocusMode ? (
        <aside
          className={`hidden shrink-0 border-r border-brand-100 bg-white transition-all duration-200 lg:block print:hidden ${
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
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-full bg-white shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-brand-100 bg-white/95 px-4 backdrop-blur-md sm:px-6 print:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {!isExamFocusMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Mở menu điều hướng"
                  className="rounded-xl border border-brand-200 p-2 text-slate-600 hover:bg-brand-50 hover:text-brand-700 lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>

                {/* Designo-style Quick Search */}
                <div ref={searchBoxRef} className="relative w-full max-w-sm">
                  <div className="flex h-10 items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/40 px-3 transition focus-within:border-brand-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/15">
                    <Search className="h-4 w-4 shrink-0 text-brand-600" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onFocus={() => setSearchOpen(true)}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setSearchOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && matchedSearchItems.length > 0) {
                          const target = matchedSearchItems[0];
                          setSearchOpen(false);
                          setSearchQuery('');
                          router.push(target.href);
                        }
                      }}
                      placeholder="Tìm nhanh chức năng..."
                      className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    <span className="hidden shrink-0 rounded-md border border-sun-200 bg-sun-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sun-800 sm:inline-block">
                      Ctrl K
                    </span>
                  </div>

                  {searchOpen ? (
                    <div className="absolute left-0 top-12 z-30 w-full rounded-2xl border border-brand-200 bg-white p-2 shadow-xl">
                      {matchedSearchItems.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-slate-500">
                          Không tìm thấy chức năng phù hợp.
                        </p>
                      ) : (
                        <ul className="max-h-64 space-y-1 overflow-y-auto">
                          {matchedSearchItems.map((item) => {
                            const Icon = item.icon;
                            return (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchOpen(false);
                                    setSearchQuery('');
                                    router.push(item.href);
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-brand-50 hover:text-brand-800"
                                >
                                  <Icon className="h-4 w-4 text-brand-600" />
                                  <span>{item.label}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 font-bold text-white shadow-sm">
                  CT
                </div>
                <div>
                  <h1 className="text-sm font-semibold text-slate-900 sm:text-base">
                    {headerInfo.title}
                  </h1>
                  <p className="hidden text-xs text-slate-500 sm:block">
                    {headerInfo.subtitle}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <StatusBadge
              tone={apiOnline ? 'success' : 'danger'}
              withDot
              label={apiOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
              className="hidden sm:inline-flex"
            />

            {isExamFocusMode ? (
              <div className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                <span className="max-w-[140px] truncate">{currentUser.fullName}</span>
                <span className="hidden text-brand-700 sm:inline">
                  · Chế độ làm bài
                </span>
              </div>
            ) : (
              <>
                {/* Notification Bell Popover */}
                <div ref={bellRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setBellOpen((prev) => !prev)}
                    aria-label="Thông báo hệ thống"
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-brand-200 bg-white text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
                  >
                    <Bell className="h-4 w-4" />
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 h-2 w-2 rounded-full bg-sun-400 ring-2 ring-white"
                    />
                  </button>

                  {bellOpen ? (
                    <div className="absolute right-0 top-11 z-30 w-72 rounded-2xl border border-brand-200 bg-white p-3.5 text-xs shadow-xl">
                      <div className="flex items-center justify-between border-b border-brand-100 pb-2">
                        <span className="font-bold text-slate-900">Trạng thái phiên</span>
                        <StatusBadge
                          tone={apiOnline ? 'brand' : 'warning'}
                          label={apiOnline ? 'Ổn định' : 'Ngoại tuyến'}
                        />
                      </div>
                      <div className="mt-2.5 space-y-2 text-slate-600">
                        <p>
                          Tài khoản: <strong className="text-slate-900">{currentUser.username}</strong>
                        </p>
                        <p>
                          Vai trò: <strong className="text-brand-700">{ROLE_LABELS[activeRole]}</strong>
                        </p>
                        <p>
                          Lưu trữ:{' '}
                          <strong className="text-slate-900">
                            {systemState?.dbEnabled ? 'Cơ sở dữ liệu' : 'Bộ nhớ cục bộ'}
                          </strong>
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* User Menu Dropdown */}
                <div ref={userMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2 rounded-full border border-brand-200 bg-white py-1 pl-1.5 pr-3 text-xs font-semibold text-slate-800 transition hover:border-brand-300 hover:bg-brand-50/70"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                      {initials || 'CT'}
                    </span>
                    <span className="max-w-[120px] truncate">{currentUser.fullName}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {userMenuOpen ? (
                    <div className="absolute right-0 top-11 z-30 w-56 rounded-2xl border border-brand-200 bg-white p-2 text-xs shadow-xl">
                      <div className="border-b border-brand-100 px-3 py-2">
                        <p className="truncate font-bold text-slate-900">
                          {currentUser.fullName}
                        </p>
                        <p className="truncate text-[11px] text-brand-700">
                          {ROLE_LABELS[activeRole]}
                        </p>
                      </div>
                      <div className="mt-1 space-y-1">
                        <Link
                          href="/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 font-medium text-slate-700 transition hover:bg-brand-50 hover:text-brand-800"
                        >
                          <UserCircle className="h-4 w-4 text-brand-600" />
                          <span>Hồ sơ cá nhân</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 font-medium text-rose-700 transition hover:bg-rose-50"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Đăng xuất</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl space-y-5">
            {!isDashboard && !isExamFocusMode ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    {headerInfo.title}
                  </h1>
                  <p className="text-xs text-slate-500">{headerInfo.subtitle}</p>
                </div>
              </div>
            ) : null}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
