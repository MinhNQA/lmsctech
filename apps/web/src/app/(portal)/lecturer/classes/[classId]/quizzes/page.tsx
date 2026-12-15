'use client';

import {
  ClassEnrollmentItemDto,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  QuizEntity,
  QuizListItemDto,
  QuizStatus,
  UserRole,
} from '@lms/shared';
import {
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  Eye,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import {
  DuplicateQuizModal,
  GrantExtraAttemptModal,
  QuizFormModal,
  QuizLockModal,
} from '@/components/assessments/QuizModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function LecturerClassQuizzesPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [classInfo, setClassInfo] = useState<ClassWithDetailsDto | null>(null);
  const [course, setCourse] = useState<CourseEntity | null>(null);
  const [quizzes, setQuizzes] = useState<QuizListItemDto[]>([]);
  const [enrollments, setEnrollments] = useState<ClassEnrollmentItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<QuizEntity | null>(null);
  const [editingAttemptCount, setEditingAttemptCount] = useState(0);
  const [loadingQuizDetail, setLoadingQuizDetail] = useState(false);

  const [dupTarget, setDupTarget] = useState<QuizListItemDto | null>(null);
  const [grantTarget, setGrantTarget] = useState<QuizListItemDto | null>(null);
  const [lockTarget, setLockTarget] = useState<QuizListItemDto | null>(null);
  const [togglingLockId, setTogglingLockId] = useState<string | null>(null);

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
      const [cls, quizList, enrList] = await Promise.all([
        provider.classes.getById(classId),
        provider.quizzes.list({ classId }),
        provider.classes.listEnrollments(classId).catch(() => []),
      ]);
      setClassInfo(cls);
      setQuizzes(quizList);
      setEnrollments(enrList);
      const crs = await provider.courses.getById(cls.courseId).catch(() => null);
      setCourse(crs);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách bài kiểm tra của lớp.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, classId, provider.classes, provider.courses, provider.quizzes]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleOpenCreate = () => {
    setEditingQuiz(null);
    setEditingAttemptCount(0);
    setFormOpen(true);
  };

  const handleOpenEdit = async (item: QuizListItemDto) => {
    setLoadingQuizDetail(true);
    try {
      const full = await provider.quizzes.getById(item.id);
      setEditingQuiz(full);
      setEditingAttemptCount(item.attemptCountTotal);
      setFormOpen(true);
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải chi tiết bài kiểm tra.',
      );
    } finally {
      setLoadingQuizDetail(false);
    }
  };

  const handlePublish = async (item: QuizListItemDto) => {
    if (
      !window.confirm(
        `Xuất bản bài kiểm tra "${item.title}" để sinh viên có thể làm bài khi đến giờ mở đề?`,
      )
    ) {
      return;
    }
    try {
      await provider.quizzes.publish(item.id);
      syncLocalCounts();
      toast.success(`Đã xuất bản bài kiểm tra "${item.title}".`);
      void fetchAll();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xuất bản bài kiểm tra.',
      );
    }
  };

  const handleDelete = async (item: QuizListItemDto) => {
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa bài kiểm tra "${item.title}"?`,
      )
    ) {
      return;
    }
    try {
      await provider.quizzes.remove(item.id);
      syncLocalCounts();
      toast.success(`Đã xóa bài kiểm tra "${item.title}".`);
      void fetchAll();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể xóa bài kiểm tra.',
      );
    }
  };

  const handleToggleClassLock = async (item: QuizListItemDto) => {
    if (classInfo?.status === ClassStatus.CLOSED) {
      toast.error('Lớp học phần đã đóng, không thể khóa hoặc mở khóa bài kiểm tra.');
      return;
    }
    setTogglingLockId(item.id);
    try {
      await provider.quizzes.updateLock(item.id, {
        isLockedForClass: !item.isLockedForClass,
      });
      syncLocalCounts();
      toast.success(
        !item.isLockedForClass
          ? `Đã khóa bài kiểm tra "${item.title}" cho cả lớp.`
          : `Đã mở khóa bài kiểm tra "${item.title}" cho cả lớp.`,
      );
      void fetchAll();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cập nhật trạng thái khóa bài kiểm tra.',
      );
    } finally {
      setTogglingLockId(null);
    }
  };

  const handleOpenStudentLock = (item: QuizListItemDto) => {
    if (classInfo?.status === ClassStatus.CLOSED) {
      toast.error('Lớp học phần đã đóng, không thể thay đổi danh sách khóa sinh viên.');
      return;
    }
    setLockTarget(item);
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
          Chỉ Giảng viên hoặc Quản trị viên mới được quản lý bài kiểm tra của lớp học phần.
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

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải danh sách bài kiểm tra lớp học...
        </span>
      </div>
    );
  }

  if (errorMsg || !classInfo) {
    return (
      <EmptyState
        title="Không tải được danh sách bài kiểm tra"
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
              Quản lý Bài kiểm tra — {classInfo.name}
            </h2>
            <p className="text-xs text-slate-600">
              Khóa học: <strong>{classInfo.courseTitle}</strong> ·{' '}
              {quizzes.length} bài kiểm tra · Tiêu chí đạt: điểm &gt; 50%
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
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo bài kiểm tra mới</span>
              </button>
            ) : null}
          </div>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Lock className="h-4 w-4 shrink-0 text-sun-700" />
            <span>
              <strong>Lớp đã đóng:</strong> Chế độ chỉ xem, không thể tạo mới,
              chỉnh sửa, xuất bản hoặc thay đổi khóa bài kiểm tra.
            </span>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/50 px-3.5 py-2 text-xs text-brand-800">
            <Info className="h-4 w-4 shrink-0 text-brand-600" />
            <span>
              Sinh viên đạt bài kiểm tra khi điểm <strong>&gt; 50%</strong>. Video bài giảng luôn mở; giảng viên có thể chủ động khóa bài kiểm tra theo lớp hoặc từng sinh viên.
            </span>
          </div>
        )}
      </section>

      {/* Quiz List */}
      {quizzes.length === 0 ? (
        <EmptyState
          title="Chưa có bài kiểm tra nào"
          description="Nhấn 'Tạo bài kiểm tra mới' để soạn câu hỏi trực tiếp hoặc nhập hàng loạt từ tệp CSV."
          icon={<ClipboardCheck className="h-6 w-6" />}
          action={
            !isClosed ? (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo bài kiểm tra đầu tiên</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {quizzes.map((q) => {
            const isDraft = q.status === QuizStatus.DRAFT;
            const hasAttempts = q.attemptCountTotal > 0;
            return (
              <article
                key={q.id}
                className="flex flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)] transition hover:border-brand-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone="brand" label={q.chapterTitle} />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {q.isLockedForClass ? (
                        <StatusBadge tone="danger" label="Đã khóa cả lớp" />
                      ) : null}
                      {(q.lockedStudentIds?.length ?? 0) > 0 ? (
                        <StatusBadge
                          tone="sun"
                          label={`Khóa ${q.lockedStudentIds?.length ?? 0} SV`}
                        />
                      ) : null}
                      {hasAttempts ? (
                        <StatusBadge
                          tone="warning"
                          label={`${q.attemptCountTotal} lượt đã làm`}
                        />
                      ) : null}
                      <StatusBadge
                        tone={isDraft ? 'neutral' : 'success'}
                        withDot
                        label={isDraft ? 'Bản nháp' : 'Đã xuất bản'}
                      />
                    </div>
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">
                    {q.title}
                  </h3>
                  {q.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                      {q.description}
                    </p>
                  ) : null}

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-brand-100 bg-brand-50/40 p-3 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <ClipboardCheck className="h-3.5 w-3.5 text-brand-600" />
                      <span>
                        <strong>{q.questionCount}</strong> câu hỏi
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-brand-600" />
                      <span>
                        <strong>{q.durationMin}</strong> phút ·{' '}
                        {q.maxAttempts === null
                          ? 'Không giới hạn lượt'
                          : `${q.maxAttempts} lượt`}
                      </span>
                    </p>
                    <p className="col-span-2 flex items-center gap-1.5 text-[11px]">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {new Date(q.openAt).toLocaleString('vi-VN')} →{' '}
                        {new Date(q.closeAt).toLocaleString('vi-VN')}
                      </span>
                    </p>
                    <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-brand-100 pt-2 text-[11px]">
                      <StatusBadge tone="info" label="Đạt khi điểm > 50%" />
                      <span className="text-slate-500">Video bài giảng luôn mở</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-brand-100 pt-3">
                  <Link
                    href={`/lecturer/classes/${classId}/quizzes/${q.id}/preview`}
                    className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-brand-600" />
                    <span>Xem trước</span>
                  </Link>

                  {!isClosed && isDraft ? (
                    <button
                      type="button"
                      onClick={() => void handlePublish(q)}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Xuất bản</span>
                    </button>
                  ) : null}

                  {!isClosed ? (
                    <button
                      type="button"
                      disabled={loadingQuizDetail}
                      onClick={() => void handleOpenEdit(q)}
                      className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-brand-50/70 px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{hasAttempts ? 'Sửa đáp án' : 'Chỉnh sửa'}</span>
                    </button>
                  ) : null}

                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={() => setDupTarget(q)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Nhân bản</span>
                    </button>
                  ) : null}

                  {!isClosed ? (
                    <button
                      type="button"
                      onClick={() => setGrantTarget(q)}
                      className="inline-flex items-center gap-1 rounded-xl border border-sun-300 bg-sun-50 px-2.5 py-1.5 text-xs font-semibold text-sun-800 hover:bg-sun-100"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Cấp thêm lượt</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={togglingLockId === q.id}
                    onClick={() => void handleToggleClassLock(q)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      isClosed
                        ? 'border-slate-200 bg-slate-100 text-slate-500'
                        : q.isLockedForClass
                          ? 'border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100'
                          : 'border-sun-300 bg-sun-50 text-sun-800 hover:bg-sun-100'
                    }`}
                  >
                    {togglingLockId === q.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : q.isLockedForClass ? (
                      <Unlock className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    <span>{q.isLockedForClass ? 'Mở khóa lớp' : 'Khóa cả lớp'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenStudentLock(q)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                      isClosed
                        ? 'border-slate-200 bg-slate-100 text-slate-500'
                        : 'border-brand-200 bg-white text-brand-800 hover:bg-brand-50'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5 text-brand-600" />
                    <span>Khóa theo sinh viên</span>
                  </button>

                  {!isClosed && !hasAttempts ? (
                    <button
                      type="button"
                      onClick={() => void handleDelete(q)}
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

      {/* Create / Edit Quiz Modal */}
      <QuizFormModal
        open={formOpen}
        classId={classId}
        chapters={course?.chapters ?? []}
        editingQuiz={editingQuiz}
        attemptCountTotal={editingAttemptCount}
        onClose={() => setFormOpen(false)}
        onSuccess={() => void fetchAll()}
      />

      {/* Duplicate Modal */}
      {dupTarget ? (
        <DuplicateQuizModal
          open={Boolean(dupTarget)}
          quizId={dupTarget.id}
          quizTitle={dupTarget.title}
          currentClassId={classId}
          onClose={() => setDupTarget(null)}
          onSuccess={() => void fetchAll()}
        />
      ) : null}

      {/* Grant Extra Attempt Modal */}
      {grantTarget ? (
        <GrantExtraAttemptModal
          open={Boolean(grantTarget)}
          quizId={grantTarget.id}
          quizTitle={grantTarget.title}
          enrollments={enrollments}
          onClose={() => setGrantTarget(null)}
          onSuccess={() => void fetchAll()}
        />
      ) : null}

      {/* Quiz Lock Modal */}
      {lockTarget ? (
        <QuizLockModal
          open={Boolean(lockTarget)}
          quiz={lockTarget}
          enrollments={enrollments}
          isClosed={isClosed}
          onClose={() => setLockTarget(null)}
          onSuccess={() => void fetchAll()}
        />
      ) : null}
    </div>
  );
}
