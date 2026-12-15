'use client';

import {
  ClassStatus,
  ClassWithDetailsDto,
  MAX_CLASS_SUPPLEMENT_BYTES,
  UserRole,
} from '@lms/shared';
import {
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  FileText,
  GraduationCap,
  MessageSquareText,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

export default function LecturerClassesPage() {
  const { provider, currentUser } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClassStatus>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchClasses = useCallback(async () => {
    if (!canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, yearList] = await Promise.all([
        provider.classes.list({ scope: 'teaching' }),
        provider.classes.listYears().catch(() => []),
      ]);
      setClasses(list);
      const mergedYears = Array.from(
        new Set([...yearList, ...list.map((c) => c.year).filter(Boolean)]),
      ).sort((a, b) => b - a);
      setYears(mergedYears);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách lớp giảng dạy.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, provider.classes]);

  useEffect(() => {
    void fetchClasses();
  }, [fetchClasses]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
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
        cls.courseTitle.toLowerCase().includes(q) ||
        cls.courseCode.toLowerCase().includes(q)
      );
    });
  }, [classes, search, statusFilter, yearFilter]);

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
          Chỉ tài khoản <strong>Giảng viên</strong> hoặc <strong>Quản trị viên</strong> mới
          có quyền truy cập danh sách lớp giảng dạy.
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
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
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Lớp giảng dạy được phân công
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Danh sách Lớp phụ trách ({filteredClasses.length}/{classes.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void fetchClasses()}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 md:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm theo tên lớp, mã lớp hoặc tên khóa học..."
              className="w-full rounded-xl border border-brand-200 bg-brand-50/30 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <select
              aria-label="Lọc theo năm học"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="ALL">Tất cả năm học</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  Năm học {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Lọc theo trạng thái lớp"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ClassStatus)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value={ClassStatus.OPEN}>Đang mở</option>
              <option value={ClassStatus.CLOSED}>Đã đóng</option>
            </select>
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {classes.length === 0 && !loading ? (
        <EmptyState
          title="Chưa có lớp học phần được phân công"
          description="Nạp dữ liệu mẫu hoặc liên hệ Giáo vụ để được phân công giảng dạy."
          icon={<GraduationCap className="h-6 w-6" />}
        />
      ) : filteredClasses.length === 0 && !loading ? (
        <EmptyState
          title="Không tìm thấy lớp học phần phù hợp"
          description="Thử thay đổi năm học, trạng thái hoặc từ khóa tìm kiếm."
          icon={<GraduationCap className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredClasses.map((cls) => {
            const isClosed = cls.status === ClassStatus.CLOSED;
            const usedPercent = Math.min(
              100,
              Math.round(
                ((cls.supplementaryUsedBytes || 0) / MAX_CLASS_SUPPLEMENT_BYTES) *
                  100,
              ),
            );

            return (
              <article
                key={cls.id}
                className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] transition hover:border-brand-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {cls.code}
                      </span>
                      <StatusBadge tone="sun" label={`Năm ${cls.year}`} />
                    </div>
                    <StatusBadge
                      tone={isClosed ? 'neutral' : 'success'}
                      withDot
                      label={isClosed ? 'Đã đóng' : 'Đang mở'}
                    />
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">
                    {cls.name}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-brand-700">
                    {cls.courseTitle} ({cls.courseCode})
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        Sĩ số: {cls.enrolledCount} / {cls.maxStudents} sinh viên
                      </span>
                    </p>
                    {cls.schedule ? (
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{cls.schedule}</span>
                      </p>
                    ) : null}
                  </div>

                  {/* Quota preview */}
                  <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600">
                        Dung lượng tài liệu bổ trợ
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatBytes(cls.supplementaryUsedBytes || 0)} / 500 MB
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-100">
                      <div
                        className="h-full rounded-full bg-brand-600"
                        style={{ width: `${usedPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 border-t border-brand-100 pt-3 sm:grid-cols-2">
                  <Link
                    href={`/lecturer/classes/${cls.id}/quizzes`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Bài kiểm tra</span>
                  </Link>
                  <Link
                    href={`/lecturer/classes/${cls.id}/forum`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-800 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-900"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    <span>Diễn đàn / Thông báo</span>
                  </Link>
                  <Link
                    href={`/lecturer/classes/${cls.id}/materials`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sun-300 bg-sun-50 px-3 py-2 text-xs font-semibold text-sun-800 hover:bg-sun-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Tài liệu bổ trợ</span>
                  </Link>
                  <Link
                    href={`/student/classes/${cls.id}/learn`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    <PlayCircle className="h-3.5 w-3.5 text-brand-600" />
                    <span>Xem giao diện học</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
