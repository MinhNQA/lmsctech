'use client';

import { ClassStatus, ClassWithDetailsDto, UserRole } from '@lms/shared';
import {
  ArrowLeft,
  ClipboardCheck,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { ClassForumSection } from '@/components/classes/ClassForumSection';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function LecturerClassForumPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const { provider, currentUser } = useDataProvider();

  const [classInfo, setClassInfo] = useState<ClassWithDetailsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ACADEMIC_STAFF ||
    currentUser?.role === UserRole.ADMIN;

  const fetchClass = useCallback(async () => {
    if (!classId || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const cls = await provider.classes.getById(classId);
      setClassInfo(cls);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải thông tin lớp học phần.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, classId, provider.classes]);

  useEffect(() => {
    void fetchClass();
  }, [fetchClass]);

  if (currentUser && !canAccess) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ tài khoản <strong>Giảng viên</strong>, <strong>Giáo vụ</strong> hoặc{' '}
          <strong>Quản trị viên</strong> mới có quyền xem diễn đàn lớp học phần.
        </p>
        <div className="mt-6">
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

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải thông tin diễn đàn lớp học...
        </span>
      </div>
    );
  }

  if (errorMsg || !classInfo) {
    return (
      <EmptyState
        title="Không tải được diễn đàn lớp học"
        description={errorMsg ?? 'Không tìm thấy lớp học phần.'}
        action={
          <Link
            href="/lecturer/classes"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Lớp giảng dạy</span>
          </Link>
        }
      />
    );
  }

  const isClosed = classInfo.status === ClassStatus.CLOSED;
  const forumMode =
    currentUser?.role === UserRole.ACADEMIC_STAFF ? 'student' : 'lecturer';

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <Link
          href="/lecturer/classes"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Lớp giảng dạy</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                {classInfo.code}
              </span>
              <StatusBadge tone="sun" label={`Năm học ${classInfo.year}`} />
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              Diễn đàn &amp; Thông báo — {classInfo.name}
            </h2>
            <p className="text-xs text-slate-600">
              Khóa học: <strong>{classInfo.courseTitle}</strong> ({classInfo.courseCode})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchClass()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </button>
            <Link
              href={`/lecturer/classes/${classId}/quizzes`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Bài kiểm tra</span>
            </Link>
            <Link
              href={`/lecturer/classes/${classId}/materials`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sun-300 bg-sun-50 px-3 py-2 text-xs font-semibold text-sun-800 hover:bg-sun-100"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Tài liệu bổ trợ</span>
            </Link>
          </div>
        </div>
      </section>

      <ClassForumSection
        classId={classId}
        mode={forumMode}
        isClosed={isClosed}
      />
    </div>
  );
}
