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
  FileCheck2,
  FileText,
  GraduationCap,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

export default function LecturerClassesPage() {
  const { provider, currentUser } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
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
      const list = await provider.classes.list({ scope: 'teaching' });
      setClasses(list);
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
              Danh sách Lớp phụ trách ({classes.length})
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
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {classes.length === 0 && !loading ? (
        <EmptyState
          title="Chưa có lớp học phần được phân công"
          description="Nạp dữ liệu mẫu hoặc liên hệ Giáo vụ để được phân công giảng dạy."
          icon={<GraduationCap className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((cls) => {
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
                    <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {cls.code}
                    </span>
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
                    {cls.courseTitle} ({cls.courseCode}) · {cls.termCode}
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
                    href={`/lecturer/classes/${cls.id}/assignments`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-800 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-900"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>Bài tập tự luận</span>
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
                    <span>Xem bài giảng</span>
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
