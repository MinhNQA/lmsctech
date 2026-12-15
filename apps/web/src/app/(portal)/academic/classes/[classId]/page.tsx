'use client';

import {
  ClassEnrollmentItemDto,
  ClassStatus,
  ClassWithDetailsDto,
  UserRole,
} from '@lms/shared';
import {
  ArrowLeft,
  Calendar,
  Loader2,
  Lock,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EnrollImportModal } from '@/components/classes/ClassModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function AcademicClassDetailPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classInfo, setClassInfo] = useState<ClassWithDetailsDto | null>(null);
  const [enrollments, setEnrollments] = useState<ClassEnrollmentItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [studentCodeInput, setStudentCodeInput] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const canManage =
    currentUser?.role === UserRole.ACADEMIC_STAFF ||
    currentUser?.role === UserRole.ADMIN;

  const fetchDetail = useCallback(async () => {
    if (!classId || !canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cls, list] = await Promise.all([
        provider.classes.getById(classId),
        provider.classes.listEnrollments(classId),
      ]);
      setClassInfo(cls);
      setEnrollments(list);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải thông tin lớp học phần.',
      );
    } finally {
      setLoading(false);
    }
  }, [canManage, classId, provider.classes]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  const handleEnrollSingle = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!studentCodeInput.trim() || !classInfo) {
      return;
    }
    setEnrolling(true);
    try {
      await provider.classes.enrollStudent(classInfo.id, {
        studentCode: studentCodeInput.trim().toUpperCase(),
      });
      setStudentCodeInput('');
      syncLocalCounts();
      toast.success('Đã ghi danh sinh viên vào lớp.');
      void fetchDetail();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể ghi danh sinh viên.',
      );
    } finally {
      setEnrolling(false);
    }
  };

  const handleRemoveEnrollment = async (item: ClassEnrollmentItemDto) => {
    if (!classInfo) {
      return;
    }
    const confirmed = window.confirm(
      `Hủy ghi danh sinh viên ${item.fullName} (${item.studentCode}) khỏi lớp?`,
    );
    if (!confirmed) {
      return;
    }
    try {
      await provider.classes.removeEnrollment(classInfo.id, item.studentId);
      syncLocalCounts();
      toast.success(`Đã xóa ${item.fullName} khỏi danh sách lớp.`);
      void fetchDetail();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể hủy ghi danh sinh viên.',
      );
    }
  };

  if (currentUser && !canManage) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Không có quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Chỉ Giáo vụ hoặc Quản trị viên mới được quản lý ghi danh lớp học phần.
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
        <span className="ml-2 text-sm text-slate-600">Đang tải danh sách ghi danh...</span>
      </div>
    );
  }

  if (errorMsg || !classInfo) {
    return (
      <EmptyState
        title="Không tải được lớp học phần"
        description={errorMsg ?? 'Lớp học phần không tồn tại.'}
        action={
          <Link
            href="/academic/classes"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Danh sách lớp</span>
          </Link>
        }
      />
    );
  }

  const isClosed = classInfo.status === ClassStatus.CLOSED;
  const capacityRatio = Math.min(
    100,
    Math.round((enrollments.length / Math.max(1, classInfo.maxStudents)) * 100),
  );

  return (
    <div className="space-y-5">
      {/* Class Summary */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm">
        <Link
          href="/academic/classes"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Quản lý lớp học phần</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-950 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {classInfo.code}
              </span>
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
              />
              <span className="text-xs font-medium text-slate-500">
                Học kỳ: {classInfo.termCode}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {classInfo.name}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Khóa học: <strong>{classInfo.courseTitle}</strong> ({classInfo.courseCode}) ·
              Giảng viên: <strong>{classInfo.lecturerName}</strong>
            </p>
            {classInfo.schedule ? (
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                <span>{classInfo.schedule}</span>
              </p>
            ) : null}
          </div>

          <div className="min-w-[220px] rounded-xl border border-brand-200 bg-brand-50/50 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Sĩ số lớp</span>
              <span className="font-mono text-brand-700">
                {enrollments.length} / {classInfo.maxStudents}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100">
              <div
                className={`h-full rounded-full transition-all ${
                  capacityRatio >= 95 ? 'bg-red-600' : 'bg-brand-600'
                }`}
                style={{ width: `${capacityRatio}%` }}
              />
            </div>
          </div>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-amber-900">
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Lớp đã đóng:</strong> Không thể thêm hoặc hủy ghi danh
              sinh viên.
            </span>
          </div>
        ) : null}
      </section>

      {/* Enroll Student Controls */}
      {!isClosed ? (
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          <form
            onSubmit={(e) => void handleEnrollSingle(e)}
            className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={studentCodeInput}
              onChange={(e) => setStudentCodeInput(e.target.value)}
              placeholder="Nhập Mã sinh viên để ghi danh (VD: SV001, SV002)..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={enrolling || !studentCodeInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {enrolling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" />
              )}
              <span>Ghi danh sinh viên</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand-300 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Nhập danh sách sinh viên (CSV)</span>
          </button>
        </section>
      ) : null}

      {/* Enrolled Students Table */}
      <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-brand-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Danh sách Sinh viên đã ghi danh ({enrollments.length})
            </h3>
          </div>
        </div>

        {enrollments.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Lớp chưa có sinh viên nào"
              description="Nhập Mã sinh viên ở trên hoặc sử dụng nhập tệp CSV để ghi danh sinh viên vào lớp."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">STT</th>
                  <th className="px-4 py-3">Mã SV</th>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Ngày ghi danh</th>
                  {!isClosed ? (
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {enrollments.map((item, idx) => (
                  <tr key={item.enrollmentId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-700">
                      {item.studentCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.fullName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.email}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(item.enrolledAt).toLocaleString('vi-VN')}
                    </td>
                    {!isClosed ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleRemoveEnrollment(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EnrollImportModal
        open={importOpen}
        classId={classInfo.id}
        className={`${classInfo.code} — ${classInfo.name}`}
        onClose={() => setImportOpen(false)}
        onSuccess={() => void fetchDetail()}
      />
    </div>
  );
}
