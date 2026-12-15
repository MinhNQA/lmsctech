'use client';

import { CourseEntity, CourseStatus, UserRole } from '@lms/shared';
import {
  BookOpen,
  Eye,
  FolderKanban,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { CourseFormModal } from '@/components/courses/CourseModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function ContentCoursesPage() {
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [courses, setCourses] = useState<CourseEntity[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CourseStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseEntity | null>(null);

  const canEdit =
    currentUser?.role === UserRole.CONTENT_MANAGER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await provider.courses.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setCourses(list);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách khóa học.',
      );
    } finally {
      setLoading(false);
    }
  }, [provider.courses, search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCourses();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchCourses]);

  const handleDeleteCourse = async (course: CourseEntity) => {
    if (!canEdit) {
      return;
    }
    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn xóa khóa học "${course.title}" (${course.code})?`,
    );
    if (!confirmed) {
      return;
    }
    try {
      await provider.courses.remove(course.id);
      syncLocalCounts();
      toast.success(`Đã xóa khóa học "${course.title}".`);
      void fetchCourses();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xóa khóa học.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Kho Khóa học &amp; Học liệu mẫu
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Danh sách Khóa học ({courses.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchCourses()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            {canEdit ? (
              <button
                type="button"
                onClick={() => {
                  setEditingCourse(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo khóa học mới</span>
              </button>
            ) : null}
          </div>
        </div>

        {!canEdit ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-sun-50 px-3.5 py-2.5 text-xs text-slate-800">
            <Eye className="h-4 w-4 shrink-0 text-brand-700" />
            <span>
              <strong>Chế độ chỉ xem:</strong> Chỉ{' '}
              <strong>Chuyên viên nội dung</strong> hoặc <strong>Quản trị viên</strong> mới có
              quyền tạo, chỉnh sửa đề cương và xóa học liệu.
            </span>
          </div>
        ) : null}

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã khóa học, tên khóa học, mã môn..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CourseStatus | '')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value={CourseStatus.PUBLISHED}>Đã xuất bản</option>
            <option value={CourseStatus.DRAFT}>Bản nháp</option>
          </select>
        </div>
      </section>

      {errorMsg ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      ) : null}

      {/* Courses List */}
      {courses.length === 0 && !loading ? (
        <EmptyState
          title="Chưa có khóa học nào"
          description="Nhấn Nạp dữ liệu mẫu ở bảng điều khiển góc dưới phải hoặc tạo khóa học mới để xây dựng chương, bài học và video."
          icon={<FolderKanban className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((course) => {
            const chapterCount = course.chapters?.length ?? 0;
            const lessonCount =
              course.chapters?.reduce((acc, ch) => acc + (ch.lessons?.length ?? 0), 0) ??
              0;
            const videoCount =
              course.chapters?.reduce(
                (acc, ch) =>
                  acc +
                  (ch.lessons?.reduce((lAcc, l) => lAcc + (l.videos?.length ?? 0), 0) ??
                    0),
                0,
              ) ?? 0;

            return (
              <article
                key={course.id}
                className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm transition hover:border-brand-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-brand-950 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {course.code}
                    </span>
                    <StatusBadge
                      tone={
                        course.status === CourseStatus.PUBLISHED ? 'success' : 'sun'
                      }
                      withDot
                      label={
                        course.status === CourseStatus.PUBLISHED
                          ? 'Đã xuất bản'
                          : 'Bản nháp'
                      }
                    />
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">
                    {course.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-brand-700">
                    Môn: {course.subjectName} ({course.subjectCode}) · {course.credits}{' '}
                    tín chỉ
                  </p>
                  {course.description ? (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {course.description}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-slate-400" />
                      {chapterCount} chương
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                      {lessonCount} bài học · {videoCount} video
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`/content/courses/${course.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    <span>{canEdit ? 'Biên tập đề cương' : 'Xem đề cương'}</span>
                  </Link>

                  {canEdit ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourse(course);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCourse(course)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CourseFormModal
        open={modalOpen}
        editingCourse={editingCourse}
        onClose={() => setModalOpen(false)}
        onSuccess={() => void fetchCourses()}
      />
    </div>
  );
}
