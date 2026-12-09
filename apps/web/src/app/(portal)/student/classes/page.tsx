'use client';

import {
  ClassStatus,
  StudentCourseProgressSummaryDto,
} from '@lms/shared';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Lock,
  PlayCircle,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function StudentClassesPage() {
  const { provider } = useDataProvider();

  const [items, setItems] = useState<StudentCourseProgressSummaryDto[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchClasses = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.progress.getMyProgress();
      setItems(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách lớp học của bạn.',
      );
    } finally {
      setLoading(false);
    }
  }, [provider.progress]);

  useEffect(() => {
    void fetchClasses();
  }, [fetchClasses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter && item.classStatus !== statusFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.classCode.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q) ||
        item.lecturerName.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header & Search */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-ptit-red-700">
              SCR-06 · Lớp học của tôi
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Lớp học phần đã ghi danh ({filtered.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void fetchClasses()}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã lớp, tên lớp, môn học, giảng viên..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-ptit-red-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-ptit-red-600 focus:outline-none"
          >
            <option value="">Tất cả trạng thái</option>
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

      {/* Enrolled Class Cards */}
      {filtered.length === 0 && !loading ? (
        <EmptyState
          title="Bạn chưa được ghi danh vào lớp học phần nào"
          description="Hãy liên hệ NV Giáo vụ hoặc đăng nhập bằng tài khoản Sinh viên mẫu (sv.minh / sv.lan) sau khi nhấn Seed Demo."
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((cls) => {
            const isClosed = cls.classStatus === ClassStatus.CLOSED;
            const percent = Math.min(100, Math.max(0, Math.round(cls.overallVideoPercent)));

            return (
              <article
                key={cls.classId}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-ptit-red-200 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {cls.classCode}
                    </span>
                    <StatusBadge
                      tone={isClosed ? 'neutral' : 'success'}
                      withDot
                      label={isClosed ? 'Đã đóng (CLOSED)' : 'Đang mở (OPEN)'}
                    />
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">
                    {cls.className}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-ptit-red-700">
                    Khóa học: {cls.courseTitle}
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      <span>Giảng viên: {cls.lecturerName}</span>
                    </p>
                    {cls.schedule ? (
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{cls.schedule}</span>
                      </p>
                    ) : null}
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        Tiến độ xem Video
                      </span>
                      <span className="font-mono font-bold text-ptit-red-700">
                        {percent}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${
                          percent >= 80 ? 'bg-emerald-600' : 'bg-ptit-red-700'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Đã mở khóa {cls.chaptersUnlocked}/{cls.totalChapters} chương
                      </span>
                      {isClosed ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Lock className="h-3 w-3" />
                          Chỉ xem
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <Link
                    href={`/student/classes/${cls.classId}/learn`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-ptit-red-800"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>Vào học (SCR-07)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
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
