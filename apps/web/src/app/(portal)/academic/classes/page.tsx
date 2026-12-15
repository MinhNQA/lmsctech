'use client';

import {
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  LecturerOptionDto,
  UserRole,
} from '@lms/shared';
import {
  ArrowLeft,
  Calendar,
  FileSpreadsheet,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { ClassFormModal } from '@/components/classes/ClassModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function AcademicClassesPage() {
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [courses, setCourses] = useState<CourseEntity[]>([]);
  const [lecturers, setLecturers] = useState<LecturerOptionDto[]>([]);

  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [yearsList, setYearsList] = useState<number[]>([]);
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassWithDetailsDto | null>(
    null,
  );

  const canManage =
    currentUser?.role === UserRole.ACADEMIC_STAFF ||
    currentUser?.role === UserRole.ADMIN;

  const fetchData = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [classList, courseList, lecturerList, fetchedYears] = await Promise.all([
        provider.classes.list({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          year: yearFilter ? Number(yearFilter) : undefined,
        }),
        provider.courses.list(),
        provider.classes.lookupLecturers(),
        provider.classes.listYears().catch(() => [] as number[]),
      ]);
      setClasses(classList);
      setCourses(courseList);
      setLecturers(lecturerList);
      setYearsList((prev) => {
        const merged = new Set<number>([
          ...prev,
          ...fetchedYears,
          ...classList.map((c) => c.year).filter((y) => Number.isFinite(y)),
        ]);
        if (yearFilter && Number.isFinite(Number(yearFilter))) {
          merged.add(Number(yearFilter));
        }
        return Array.from(merged).sort((a, b) => b - a);
      });
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách lớp học phần.',
      );
    } finally {
      setLoading(false);
    }
  }, [canManage, provider.classes, provider.courses, search, statusFilter, yearFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  const handleDeleteClass = async (cls: ClassWithDetailsDto) => {
    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn xóa lớp học phần "${cls.name}" (${cls.code})?`,
    );
    if (!confirmed) {
      return;
    }
    try {
      await provider.classes.remove(cls.id);
      syncLocalCounts();
      toast.success(`Đã xóa lớp "${cls.name}".`);
      void fetchData();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xóa lớp học phần.',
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
          Chỉ tài khoản <strong>Giáo vụ</strong> hoặc <strong>Quản trị viên</strong> mới
          được phép truy cập màn hình Quản lý lớp học phần.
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

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Quản lý Lớp học phần &amp; Phân công Giảng viên
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Danh sách Lớp học phần ({classes.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              <span>Mở lớp học phần mới</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã lớp, tên lớp, khóa học, giảng viên, năm học..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Lọc theo năm học"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">Tất cả năm học</option>
            {yearsList.map((y) => (
              <option key={y} value={String(y)}>
                Năm {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClassStatus | '')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value={ClassStatus.OPEN}>Đang mở</option>
            <option value={ClassStatus.CLOSED}>Đã đóng</option>
          </select>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {classes.length === 0 && !loading ? (
        <EmptyState
          title="Chưa có lớp học phần nào"
          description="Nhấn Mở lớp học phần mới hoặc Nạp dữ liệu mẫu ở góc dưới phải để khởi tạo lớp học."
          icon={<FileSpreadsheet className="h-6 w-6" />}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-brand-50/50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Lớp học phần</th>
                  <th className="px-4 py-3">Khóa học mẫu</th>
                  <th className="px-4 py-3">Giảng viên</th>
                  <th className="px-4 py-3">Sĩ số</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {classes.map((cls) => {
                  const isClosed = cls.status === ClassStatus.CLOSED;
                  return (
                    <tr key={cls.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-brand-700">
                          {cls.code}
                        </div>
                        <div className="font-semibold text-slate-900">{cls.name}</div>
                        {cls.schedule ? (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                            <Calendar className="h-3 w-3" />
                            <span>{cls.schedule}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-slate-800">
                          {cls.courseTitle}
                        </div>
                        <div className="text-slate-500">
                          {cls.courseCode} · {cls.termCode} · Năm {cls.year}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {cls.lecturerName}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                          <Users className="h-3 w-3 text-slate-500" />
                          {cls.enrolledCount}/{cls.maxStudents}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={isClosed ? 'neutral' : 'success'}
                          withDot
                          label={isClosed ? 'Đã đóng' : 'Đang mở'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/lecturer/classes/${cls.id}/forum`}
                            className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Diễn đàn</span>
                          </Link>
                          <Link
                            href={`/academic/classes/${cls.id}`}
                            className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                          >
                            <Users className="h-3.5 w-3.5" />
                            <span>Ghi danh</span>
                          </Link>
                          <button
                            type="button"
                            disabled={isClosed}
                            onClick={() => {
                              setEditingClass(cls);
                              setModalOpen(true);
                            }}
                            title={isClosed ? 'Lớp đã đóng' : 'Sửa lớp'}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isClosed}
                            onClick={() => void handleDeleteClass(cls)}
                            title={isClosed ? 'Lớp đã đóng' : 'Xóa lớp'}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ClassFormModal
        open={modalOpen}
        editingClass={editingClass}
        courses={courses}
        lecturers={lecturers}
        onClose={() => setModalOpen(false)}
        onSuccess={() => void fetchData()}
      />
    </div>
  );
}
