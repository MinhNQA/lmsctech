'use client';

import {
  ChapterEntity,
  CourseEntity,
  CourseStatus,
  LessonEntity,
  MaterialItem,
  UserRole,
  VideoItem,
} from '@lms/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Download,
  Eye,
  FileText,
  Film,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AddMaterialModal,
  AddVideoModal,
  CourseFormModal,
  MediaDeleteWarningState,
  MediaInUseConfirmModal,
} from '@/components/courses/CourseModals';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes, formatDurationSec } from '@/lib/format';

function extractInUseCounts(
  details: unknown,
  fallbackViewCount: number,
  fallbackDownloadCount: number,
): { viewCount: number; downloadCount: number } {
  if (details && typeof details === 'object') {
    const record = details as Record<string, unknown>;
    const viewCount = Number(record.viewCount ?? fallbackViewCount);
    const downloadCount = Number(record.downloadCount ?? fallbackDownloadCount);
    return {
      viewCount: Number.isFinite(viewCount) ? viewCount : fallbackViewCount,
      downloadCount: Number.isFinite(downloadCount)
        ? downloadCount
        : fallbackDownloadCount,
    };
  }
  return { viewCount: fallbackViewCount, downloadCount: fallbackDownloadCount };
}

export default function CourseDetailEditorPage() {
  const params = useParams<{ courseId: string }>();
  const courseId = params?.courseId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [course, setCourse] = useState<CourseEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline create chapter / lesson
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [addingLessonChapterId, setAddingLessonChapterId] = useState<string | null>(
    null,
  );
  const [newLessonTitle, setNewLessonTitle] = useState('');

  // Modals
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [videoModalTarget, setVideoModalTarget] = useState<{
    lessonId: string;
    lessonTitle: string;
  } | null>(null);
  const [materialModalTarget, setMaterialModalTarget] = useState<{
    lessonId: string;
    lessonTitle: string;
  } | null>(null);
  const [deleteWarning, setDeleteWarning] =
    useState<MediaDeleteWarningState | null>(null);

  const canEdit =
    currentUser?.role === UserRole.CONTENT_MANAGER ||
    currentUser?.role === UserRole.ADMIN;

  const loadCourse = useCallback(async () => {
    if (!courseId) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.courses.getById(courseId);
      setCourse(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải chi tiết khóa học.',
      );
    } finally {
      setLoading(false);
    }
  }, [courseId, provider.courses]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const handleAddChapter = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newChapterTitle.trim() || !course) {
      return;
    }
    setMutating(true);
    try {
      const updated = await provider.courses.createChapter(course.id, {
        title: newChapterTitle.trim(),
      });
      setCourse(updated);
      setNewChapterTitle('');
      syncLocalCounts();
      toast.success('Đã thêm chương mới.');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError ? error.message : 'Không thể thêm chương.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleRenameChapter = async (chapter: ChapterEntity) => {
    if (!course) {
      return;
    }
    const nextTitle = window.prompt('Nhập tên chương mới:', chapter.title);
    if (!nextTitle || !nextTitle.trim() || nextTitle.trim() === chapter.title) {
      return;
    }
    setMutating(true);
    try {
      const updated = await provider.courses.updateChapter(course.id, chapter.id, {
        title: nextTitle.trim(),
      });
      setCourse(updated);
      syncLocalCounts();
      toast.success('Đã cập nhật tên chương.');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cập nhật chương.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleMoveChapter = async (index: number, direction: -1 | 1) => {
    if (!course) {
      return;
    }
    const chapters = [...(course.chapters ?? [])].sort((a, b) => a.order - b.order);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= chapters.length) {
      return;
    }
    const swapped = [...chapters];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(targetIdx, 0, moved);

    setMutating(true);
    try {
      const updated = await provider.courses.reorderChapters(course.id, {
        ids: swapped.map((c) => c.id),
      });
      setCourse(updated);
      syncLocalCounts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thay đổi thứ tự chương.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleAddLesson = async (chapterId: string) => {
    if (!course || !newLessonTitle.trim()) {
      return;
    }
    setMutating(true);
    try {
      const updated = await provider.courses.createLesson(course.id, chapterId, {
        title: newLessonTitle.trim(),
      });
      setCourse(updated);
      setNewLessonTitle('');
      setAddingLessonChapterId(null);
      syncLocalCounts();
      toast.success('Đã thêm bài học mới.');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thêm bài học.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleRenameLesson = async (chapterId: string, lesson: LessonEntity) => {
    if (!course) {
      return;
    }
    const nextTitle = window.prompt('Nhập tên bài học mới:', lesson.title);
    if (!nextTitle || !nextTitle.trim() || nextTitle.trim() === lesson.title) {
      return;
    }
    setMutating(true);
    try {
      const updated = await provider.courses.updateLesson(
        course.id,
        chapterId,
        lesson.id,
        { title: nextTitle.trim() },
      );
      setCourse(updated);
      syncLocalCounts();
      toast.success('Đã cập nhật tên bài học.');
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cập nhật bài học.',
      );
    } finally {
      setMutating(false);
    }
  };

  const handleMoveLesson = async (
    chapter: ChapterEntity,
    index: number,
    direction: -1 | 1,
  ) => {
    if (!course) {
      return;
    }
    const lessons = [...(chapter.lessons ?? [])].sort((a, b) => a.order - b.order);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= lessons.length) {
      return;
    }
    const swapped = [...lessons];
    const [moved] = swapped.splice(index, 1);
    swapped.splice(targetIdx, 0, moved);

    setMutating(true);
    try {
      const updated = await provider.courses.reorderLessons(course.id, chapter.id, {
        ids: swapped.map((l) => l.id),
      });
      setCourse(updated);
      syncLocalCounts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thay đổi thứ tự bài học.',
      );
    } finally {
      setMutating(false);
    }
  };

  const executeProtectedDelete = async (params: {
    title: string;
    targetLabel: string;
    fallbackViewCount: number;
    fallbackDownloadCount: number;
    perform: (confirm: boolean) => Promise<CourseEntity>;
  }) => {
    setMutating(true);
    try {
      const updated = await params.perform(false);
      setCourse(updated);
      syncLocalCounts();
      toast.success(`Đã xóa ${params.targetLabel} "${params.title}".`);
    } catch (error) {
      if (
        error instanceof ClientApiError &&
        error.code === 'MEDIA_IN_USE_CONFIRM_REQUIRED'
      ) {
        const counts = extractInUseCounts(
          error.details,
          params.fallbackViewCount,
          params.fallbackDownloadCount,
        );
        setDeleteWarning({
          title: params.title,
          targetLabel: params.targetLabel,
          viewCount: counts.viewCount,
          downloadCount: counts.downloadCount,
          message: error.message,
          onConfirm: async () => {
            setMutating(true);
            try {
              const confirmedCourse = await params.perform(true);
              setCourse(confirmedCourse);
              setDeleteWarning(null);
              syncLocalCounts();
              toast.success(`Đã xác nhận xóa "${params.title}".`);
            } catch (confirmErr) {
              toast.error(
                confirmErr instanceof ClientApiError
                  ? confirmErr.message
                  : 'Xóa học liệu thất bại.',
              );
            } finally {
              setMutating(false);
            }
          },
        });
      } else {
        toast.error(
          error instanceof ClientApiError
            ? error.message
            : 'Không thể xóa đối tượng.',
        );
      }
    } finally {
      setMutating(false);
    }
  };

  const handleDeleteChapter = (chapter: ChapterEntity) => {
    if (!course) {
      return;
    }
    const views = chapter.lessons.reduce(
      (sum, l) => sum + l.videos.reduce((vSum, v) => vSum + (v.viewCount ?? 0), 0),
      0,
    );
    const downloads = chapter.lessons.reduce(
      (sum, l) =>
        sum + l.materials.reduce((mSum, m) => mSum + (m.downloadCount ?? 0), 0),
      0,
    );
    void executeProtectedDelete({
      title: chapter.title,
      targetLabel: 'Chương',
      fallbackViewCount: views,
      fallbackDownloadCount: downloads,
      perform: (confirm) =>
        provider.courses.removeChapter(course.id, chapter.id, confirm),
    });
  };

  const handleDeleteLesson = (chapterId: string, lesson: LessonEntity) => {
    if (!course) {
      return;
    }
    const views = lesson.videos.reduce((s, v) => s + (v.viewCount ?? 0), 0);
    const downloads = lesson.materials.reduce(
      (s, m) => s + (m.downloadCount ?? 0),
      0,
    );
    void executeProtectedDelete({
      title: lesson.title,
      targetLabel: 'Bài học',
      fallbackViewCount: views,
      fallbackDownloadCount: downloads,
      perform: (confirm) =>
        provider.courses.removeLesson(course.id, chapterId, lesson.id, confirm),
    });
  };

  const handleDeleteVideo = (lessonId: string, video: VideoItem) => {
    if (!course) {
      return;
    }
    void executeProtectedDelete({
      title: video.title,
      targetLabel: 'Video',
      fallbackViewCount: video.viewCount ?? 0,
      fallbackDownloadCount: 0,
      perform: (confirm) =>
        provider.courses.removeLessonMedia(
          course.id,
          lessonId,
          video.id,
          'video',
          confirm,
        ),
    });
  };

  const handleDeleteMaterial = (lessonId: string, material: MaterialItem) => {
    if (!course) {
      return;
    }
    void executeProtectedDelete({
      title: material.title,
      targetLabel: 'Tài liệu',
      fallbackViewCount: 0,
      fallbackDownloadCount: material.downloadCount ?? 0,
      perform: (confirm) =>
        provider.courses.removeLessonMedia(
          course.id,
          lessonId,
          material.id,
          'material',
          confirm,
        ),
    });
  };

  const handleDownloadMaterial = async (material: MaterialItem) => {
    if (!course) {
      return;
    }
    try {
      await provider.courses.downloadMaterial(
        course.id,
        material.id,
        material.url,
        material.title,
      );
      syncLocalCounts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải xuống tài liệu.',
      );
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">Đang tải đề cương khóa học...</span>
      </div>
    );
  }

  if (errorMsg || !course) {
    return (
      <EmptyState
        title="Không tải được khóa học"
        description={errorMsg ?? 'Khóa học không tồn tại.'}
        action={
          <Link
            href="/content/courses"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Kho khóa học</span>
          </Link>
        }
      />
    );
  }

  const sortedChapters = [...(course.chapters ?? [])].sort(
    (a, b) => a.order - b.order,
  );

  return (
    <div className="space-y-5">
      {/* Top Course Summary */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div>
            <Link
              href="/content/courses"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại Kho khóa học</span>
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-950 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {course.code}
              </span>
              <StatusBadge
                tone={course.status === CourseStatus.PUBLISHED ? 'success' : 'sun'}
                withDot
                label={course.status === CourseStatus.PUBLISHED ? 'Đã xuất bản' : 'Bản nháp'}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">{course.title}</h2>
            <p className="mt-1 text-xs text-slate-600">
              Môn học: <strong>{course.subjectName}</strong> ({course.subjectCode}) ·{' '}
              {course.credits} tín chỉ
            </p>
          </div>

          {canEdit ? (
            <button
              type="button"
              onClick={() => setCourseModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Sửa thông tin khóa học</span>
            </button>
          ) : null}
        </div>

        {!canEdit ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-sun-50 px-3.5 py-2.5 text-xs text-slate-800">
            <Eye className="h-4 w-4 shrink-0 text-brand-700" />
            <span>
              Bạn đang xem đề cương ở chế độ chỉ đọc. Chỉ Chuyên viên nội dung hoặc
              Quản trị viên mới có thể chỉnh sửa.
            </span>
          </div>
        ) : null}
      </section>

      {/* Add Chapter Inline Form */}
      {canEdit ? (
        <form
          onSubmit={(e) => void handleAddChapter(e)}
          className="flex flex-col gap-2 rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-sm sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={newChapterTitle}
            onChange={(e) => setNewChapterTitle(e.target.value)}
            placeholder="Nhập tên chương mới (VD: Chương 3: Xử lý bất đồng bộ)..."
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={mutating || !newChapterTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm chương</span>
          </button>
        </form>
      ) : null}

      {/* Curriculum Tree: Chapters -> Lessons -> Videos & Materials */}
      {sortedChapters.length === 0 ? (
        <EmptyState
          title="Khóa học chưa có chương nào"
          description="Hãy thêm chương đầu tiên để tổ chức bài học, video và tài liệu."
          icon={<Layers className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-4">
          {sortedChapters.map((chapter, chIdx) => {
            const sortedLessons = [...(chapter.lessons ?? [])].sort(
              (a, b) => a.order - b.order,
            );

            return (
              <section
                key={chapter.id}
                className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-sm"
              >
                {/* Chapter Header */}
                <div className="flex flex-col justify-between gap-3 border-b border-brand-100 bg-brand-50/50 px-5 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                      {chIdx + 1}
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {chapter.title}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {sortedLessons.length} bài học
                      </p>
                    </div>
                  </div>

                  {canEdit ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={mutating || chIdx === 0}
                        onClick={() => void handleMoveChapter(chIdx, -1)}
                        title="Di chuyển chương lên"
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={mutating || chIdx === sortedChapters.length - 1}
                        onClick={() => void handleMoveChapter(chIdx, 1)}
                        title="Di chuyển chương xuống"
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => void handleRenameChapter(chapter)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Đổi tên</span>
                      </button>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => {
                          setAddingLessonChapterId(chapter.id);
                          setNewLessonTitle('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Thêm bài học</span>
                      </button>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => handleDeleteChapter(chapter)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Add Lesson Inline Form */}
                {canEdit && addingLessonChapterId === chapter.id ? (
                  <div className="flex flex-col gap-2 border-b border-brand-100 bg-brand-50/40 px-5 py-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={newLessonTitle}
                      onChange={(e) => setNewLessonTitle(e.target.value)}
                      placeholder="Nhập tên bài học mới..."
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={mutating || !newLessonTitle.trim()}
                        onClick={() => void handleAddLesson(chapter.id)}
                        className="rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                      >
                        Lưu bài học
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingLessonChapterId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Lessons inside chapter */}
                <div className="divide-y divide-slate-100">
                  {sortedLessons.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-slate-500">
                      Chương này chưa có bài học nào.
                    </div>
                  ) : (
                    sortedLessons.map((lesson, lIdx) => (
                      <div key={lesson.id} className="space-y-3 p-5">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2">
                            <BookOpen className="h-4 w-4 shrink-0 text-brand-700" />
                            <h4 className="text-sm font-semibold text-slate-900">
                              {lesson.title}
                            </h4>
                          </div>

                          {canEdit ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={mutating || lIdx === 0}
                                onClick={() => void handleMoveLesson(chapter, lIdx, -1)}
                                title="Di chuyển bài học lên"
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  mutating || lIdx === sortedLessons.length - 1
                                }
                                onClick={() => void handleMoveLesson(chapter, lIdx, 1)}
                                title="Di chuyển bài học xuống"
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRenameLesson(chapter.id, lesson)
                                }
                                className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Đổi tên
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setVideoModalTarget({
                                    lessonId: lesson.id,
                                    lessonTitle: lesson.title,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-100"
                              >
                                <Film className="h-3 w-3" />
                                <span>+ Video</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMaterialModalTarget({
                                    lessonId: lesson.id,
                                    lessonTitle: lesson.title,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-sun-300 bg-sun-50 px-2 py-1 text-[11px] font-semibold text-sun-800 hover:bg-sun-100"
                              >
                                <FileText className="h-3 w-3" />
                                <span>+ Tài liệu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLesson(chapter.id, lesson)}
                                className="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                              >
                                Xóa bài
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {/* Videos & Materials grids */}
                        <div className="grid gap-3 pl-0 sm:grid-cols-2 sm:pl-6">
                          {/* Videos */}
                          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              Video bài giảng ({lesson.videos.length})
                            </p>
                            {lesson.videos.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                Không có video (miễn điều kiện xem video)
                              </p>
                            ) : (
                              <ul className="space-y-1.5">
                                {lesson.videos.map((video) => (
                                  <li
                                    key={video.id}
                                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-semibold text-slate-800">
                                        {video.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        Thời lượng: {formatDurationSec(video.durationSec)} ·{' '}
                                        {video.viewCount} lượt xem
                                      </p>
                                    </div>
                                    {canEdit ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeleteVideo(lesson.id, video)
                                        }
                                        title="Xóa video"
                                        className="rounded p-1 text-red-600 hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          {/* Materials */}
                          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              Tài liệu bài học ({lesson.materials.length})
                            </p>
                            {lesson.materials.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                Chưa có tài liệu đính kèm
                              </p>
                            ) : (
                              <ul className="space-y-1.5">
                                {lesson.materials.map((mat) => (
                                  <li
                                    key={mat.id}
                                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-semibold text-slate-800">
                                        {mat.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        {formatBytes(mat.sizeBytes)} · {mat.downloadCount}{' '}
                                        lượt tải
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void handleDownloadMaterial(mat)}
                                        title="Tải xuống"
                                        className="rounded p-1 text-sky-700 hover:bg-sky-50"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </button>
                                      {canEdit ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteMaterial(lesson.id, mat)
                                          }
                                          title="Xóa tài liệu"
                                          className="rounded p-1 text-red-600 hover:bg-red-50"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      ) : null}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <CourseFormModal
        open={courseModalOpen}
        editingCourse={course}
        onClose={() => setCourseModalOpen(false)}
        onSuccess={(updated) => setCourse(updated)}
      />

      <AddVideoModal
        open={Boolean(videoModalTarget)}
        courseId={course.id}
        lessonId={videoModalTarget?.lessonId ?? ''}
        lessonTitle={videoModalTarget?.lessonTitle ?? ''}
        onClose={() => setVideoModalTarget(null)}
        onSuccess={(updated) => setCourse(updated)}
      />

      <AddMaterialModal
        open={Boolean(materialModalTarget)}
        courseId={course.id}
        lessonId={materialModalTarget?.lessonId ?? ''}
        lessonTitle={materialModalTarget?.lessonTitle ?? ''}
        onClose={() => setMaterialModalTarget(null)}
        onSuccess={(updated) => setCourse(updated)}
      />

      <MediaInUseConfirmModal
        warning={deleteWarning}
        confirming={mutating}
        onCancel={() => setDeleteWarning(null)}
        onConfirm={() => {
          if (deleteWarning) {
            void deleteWarning.onConfirm();
          }
        }}
      />
    </div>
  );
}
