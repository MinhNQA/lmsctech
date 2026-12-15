'use client';

import {
  AssignmentListItemDto,
  ChapterEntity,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  UserRole,
} from '@lms/shared';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  Edit3,
  FileCheck2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { toLocalDateTimeInput } from '@/lib/format';

export default function LecturerClassAssignmentsPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classInfo, setClassInfo] = useState<ClassWithDetailsDto | null>(null);
  const [course, setCourse] = useState<CourseEntity | null>(null);
  const [assignments, setAssignments] = useState<AssignmentListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentListItemDto | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [openAt, setOpenAt] = useState('');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchAll = useCallback(async () => {
    if (!classId || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cls, list] = await Promise.all([
        provider.classes.getById(classId),
        provider.assignments.list({ classId }),
      ]);
      setClassInfo(cls);
      setAssignments(list);
      const crs = await provider.courses.getById(cls.courseId).catch(() => null);
      setCourse(crs);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách bài tập của lớp.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, classId, provider.assignments, provider.classes, provider.courses]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const openCreateModal = () => {
    const now = new Date();
    const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    setEditing(null);
    setTitle('');
    setDescription('');
    setChapterId('');
    setOpenAt(toLocalDateTimeInput(now.toISOString()));
    setDeadline(toLocalDateTimeInput(sevenDays.toISOString()));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (asg: AssignmentListItemDto) => {
    setEditing(asg);
    setTitle(asg.title);
    setDescription(asg.description);
    setChapterId(asg.chapterId ?? '');
    setOpenAt(toLocalDateTimeInput(asg.openAt));
    setDeadline(toLocalDateTimeInput(asg.deadline));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      const msg = 'Vui lòng nhập tiêu đề bài tập.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (!description.trim()) {
      const msg = 'Vui lòng nhập yêu cầu / mô tả bài tập.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    const openDate = new Date(openAt);
    const deadlineDate = new Date(deadline);
    if (Number.isNaN(openDate.getTime()) || Number.isNaN(deadlineDate.getTime())) {
      const msg = 'Vui lòng chọn thời gian mở và hạn nộp bài hợp lệ.';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (deadlineDate.getTime() <= openDate.getTime()) {
      const msg = 'Hạn nộp bài phải sau thời điểm mở bài.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await provider.assignments.update(editing.id, {
          title: title.trim(),
          description: description.trim(),
          chapterId: chapterId || undefined,
          openAt: openDate.toISOString(),
          deadline: deadlineDate.toISOString(),
        });
        toast.success(`Đã cập nhật bài tập "${title.trim()}".`);
      } else {
        await provider.assignments.create({
          classId,
          chapterId: chapterId || undefined,
          title: title.trim(),
          description: description.trim(),
          openAt: openDate.toISOString(),
          deadline: deadlineDate.toISOString(),
        });
        toast.success(`Đã tạo bài tập "${title.trim()}".`);
      }
      syncLocalCounts();
      setModalOpen(false);
      void fetchAll();
    } catch (error) {
      setFormError(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu bài tập.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (asg: AssignmentListItemDto) => {
    if (
      !window.confirm(`Bạn có chắc chắn muốn xóa bài tập "${asg.title}"?`)
    ) {
      return;
    }
    try {
      await provider.assignments.remove(asg.id);
      syncLocalCounts();
      toast.success(`Đã xóa bài tập "${asg.title}".`);
      void fetchAll();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xóa bài tập.',
      );
    }
  };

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
          Chỉ Giảng viên hoặc Quản trị viên mới được quản lý bài tập lớp học.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải danh sách bài tập...
        </span>
      </div>
    );
  }

  if (errorMsg || !classInfo) {
    return (
      <EmptyState
        title="Không tải được bài tập lớp"
        description={errorMsg ?? 'Không tìm thấy lớp học phần.'}
        action={
          <Link
            href="/lecturer/classes"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Lớp giảng dạy</span>
          </Link>
        }
      />
    );
  }

  const isClosed = classInfo.status === ClassStatus.CLOSED;
  const chapterMap = new Map<string, ChapterEntity>(
    (course?.chapters ?? []).map((ch) => [ch.id, ch]),
  );

  return (
    <div className="space-y-5">
      {/* Header */}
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
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              Quản lý Bài tập Tự luận — {classInfo.name}
            </h2>
            <p className="text-xs text-slate-600">
              Khóa học: <strong>{classInfo.courseTitle}</strong> ·{' '}
              {assignments.length} bài tập
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </button>
            {!isClosed ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo bài tập mới</span>
              </button>
            ) : null}
          </div>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Lock className="h-4 w-4 shrink-0 text-sun-700" />
            <span>
              <strong>Lớp đã đóng:</strong> Không thể tạo mới, chỉnh sửa
              bài tập hoặc chấm điểm thêm.
            </span>
          </div>
        ) : null}
      </section>

      {/* Assignment Cards */}
      {assignments.length === 0 ? (
        <EmptyState
          title="Chưa có bài tập tự luận nào"
          description="Nhấn 'Tạo bài tập mới' để giao bài tập nộp tệp cho sinh viên trong lớp."
          icon={<FileCheck2 className="h-6 w-6" />}
          action={
            !isClosed ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo bài tập đầu tiên</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((asg) => {
            const chapterTitle = asg.chapterId
              ? chapterMap.get(asg.chapterId)?.title
              : undefined;
            const submitted = asg.submittedCount ?? 0;
            const enrolled = asg.enrolledCount ?? classInfo.enrolledCount;
            const graded = asg.gradedCount ?? 0;
            const published = asg.publishedCount ?? 0;

            return (
              <article
                key={asg.id}
                className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] transition hover:border-brand-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {chapterTitle ? (
                      <StatusBadge tone="brand" label={chapterTitle} />
                    ) : (
                      <StatusBadge tone="neutral" label="Bài tập toàn lớp" />
                    )}
                    <StatusBadge
                      tone={asg.isPastDeadline ? 'danger' : 'success'}
                      withDot
                      label={asg.isPastDeadline ? 'Đã hết hạn' : 'Đang mở nộp'}
                    />
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">
                    {asg.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {asg.description}
                  </p>

                  <div className="mt-3 space-y-1.5 rounded-xl border border-brand-100 bg-brand-50/40 p-3 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        Mở: {new Date(asg.openAt).toLocaleString('vi-VN')}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Calendar className="h-3.5 w-3.5 text-brand-600" />
                      <span>
                        Hạn nộp: {new Date(asg.deadline).toLocaleString('vi-VN')}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-brand-600" />
                        Đã nộp: <strong>{submitted}/{enrolled}</strong>
                      </span>
                      <span>
                        Đã chấm: <strong>{graded}</strong>
                      </span>
                      <span className="text-brand-700">
                        Đã công bố: <strong>{published}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-brand-100 pt-3">
                  <Link
                    href={`/lecturer/classes/${classId}/assignments/${asg.id}/grade`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Chấm điểm</span>
                  </Link>
                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={() => openEditModal(asg)}
                      className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Chỉnh sửa</span>
                    </button>
                  ) : null}
                  {!isClosed && submitted === 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleDelete(asg)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa</span>
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Assignment Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-brand-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Chỉnh sửa Bài tập' : 'Tạo Bài tập Tự luận mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-brand-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4 p-5">
              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tiêu đề bài tập *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Bài tập thực hành Tuần 2 — Thiết kế CSDL"
                  className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Gắn vào Chương (tùy chọn)
                </label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                >
                  <option value="">-- Bài tập chung toàn lớp --</option>
                  {(course?.chapters ?? []).map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.order}. {ch.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mô tả / Yêu cầu chi tiết *
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả yêu cầu bài làm, định dạng tệp nộp (.pdf, .docx, .zip)..."
                  className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Thời điểm mở nộp *
                  </label>
                  <input
                    type="datetime-local"
                    value={openAt}
                    onChange={(e) => setOpenAt(e.target.value)}
                    className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Hạn chót nộp bài *
                  </label>
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-brand-100 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>{editing ? 'Lưu thay đổi' : 'Tạo bài tập'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
