'use client';

import {
  AssignmentListItemDto,
  ChapterProgressSummaryDto,
  ClassLearningViewDto,
  ClassStatus,
  LessonEntity,
  MaterialItem,
  QuizListItemDto,
  QuizStatus,
  SubmissionStatus,
  UpdateVideoProgressResponseDto,
  VIDEO_GATE_THRESHOLD_PERCENT,
  VideoProgressDetailDto,
} from '@lms/shared';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FileText,
  Film,
  ListTree,
  Loader2,
  Lock,
  PlayCircle,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IntervalVideoPlayer } from '@/components/learning/IntervalVideoPlayer';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { resolveApiAssetUrl } from '@/lib/data-provider/rest-api.provider';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes, formatDurationSec } from '@/lib/format';

function getQuizGateText(chapter: ChapterProgressSummaryDto): {
  label: string;
  tone: 'success' | 'warning' | 'info';
} {
  if (chapter.bypassedNoVideo || chapter.videoCount === 0) {
    return {
      label: 'Không yêu cầu video (BR-04)',
      tone: 'info',
    };
  }
  if (chapter.quizUnlocked) {
    return {
      label: `Mở khóa Quiz >= ${VIDEO_GATE_THRESHOLD_PERCENT}%`,
      tone: 'success',
    };
  }
  return {
    label: `Bạn đã xem ${Math.round(chapter.percent)}%, cần tối thiểu ${VIDEO_GATE_THRESHOLD_PERCENT}%`,
    tone: 'warning',
  };
}

function getSubmissionStatusBadge(status?: SubmissionStatus | null): {
  label: string;
  tone: 'neutral' | 'info' | 'warning' | 'success';
} {
  switch (status) {
    case SubmissionStatus.DA_CO_DIEM:
      return { label: 'Đã có điểm', tone: 'success' };
    case SubmissionStatus.CHO_CHAM:
      return { label: 'Chờ chấm', tone: 'warning' };
    case SubmissionStatus.DA_NOP:
      return { label: 'Đã nộp', tone: 'info' };
    default:
      return { label: 'Chưa nộp', tone: 'neutral' };
  }
}

export default function StudentClassLearnPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [learningView, setLearningView] = useState<ClassLearningViewDto | null>(
    null,
  );
  const [quizzes, setQuizzes] = useState<QuizListItemDto[]>([]);
  const [assignments, setAssignments] = useState<AssignmentListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const loadLearningView = useCallback(async () => {
    if (!classId) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, quizList, assignmentList] = await Promise.all([
        provider.progress.getClassLearningView(classId),
        provider.quizzes.list({ classId }).catch(() => [] as QuizListItemDto[]),
        provider.assignments
          .list({ classId })
          .catch(() => [] as AssignmentListItemDto[]),
      ]);
      setLearningView(data);
      setQuizzes(quizList);
      setAssignments(assignmentList);

      // Select initial chapter / lesson / video
      const firstChapter = data.chapters[0];
      if (firstChapter) {
        setSelectedChapterId((prev) => prev || firstChapter.chapterId);
        const firstVideo = firstChapter.videos[0];
        if (firstVideo) {
          setSelectedLessonId((prev) => prev || firstVideo.lessonId);
          setSelectedVideoId((prev) => prev || firstVideo.videoId);
        } else {
          const courseChapter = data.course.chapters.find(
            (c) => c.id === firstChapter.chapterId,
          );
          const firstLesson = courseChapter?.lessons[0];
          if (firstLesson) {
            setSelectedLessonId((prev) => prev || firstLesson.id);
          }
        }
      }
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải không gian học tập của lớp.',
      );
    } finally {
      setLoading(false);
    }
  }, [classId, provider.assignments, provider.progress, provider.quizzes]);

  useEffect(() => {
    void loadLearningView();
  }, [loadLearningView]);

  const handleProgressUpdated = useCallback(
    (res: UpdateVideoProgressResponseDto) => {
      setLearningView((prev) => {
        if (!prev) {
          return prev;
        }
        const nextChapters = prev.chapters.map((ch) =>
          ch.chapterId === res.chapterSummary.chapterId ? res.chapterSummary : ch,
        );
        const totalDuration = nextChapters.reduce(
          (s, ch) => s + ch.totalDurationSec,
          0,
        );
        const totalWatched = nextChapters.reduce(
          (s, ch) => s + ch.totalWatchedSec,
          0,
        );
        const overallVideoPercent =
          totalDuration > 0
            ? Math.min(100, Math.round((totalWatched / totalDuration) * 10000) / 100)
            : 100;
        return {
          ...prev,
          chapters: nextChapters,
          overallVideoPercent,
        };
      });
    },
    [],
  );

  const selectedChapterSummary = useMemo(() => {
    if (!learningView) {
      return null;
    }
    return (
      learningView.chapters.find((c) => c.chapterId === selectedChapterId) ??
      learningView.chapters[0] ??
      null
    );
  }, [learningView, selectedChapterId]);

  const selectedCourseChapter = useMemo(() => {
    if (!learningView || !selectedChapterSummary) {
      return null;
    }
    return (
      learningView.course.chapters.find(
        (c) => c.id === selectedChapterSummary.chapterId,
      ) ?? null
    );
  }, [learningView, selectedChapterSummary]);

  const selectedLesson: LessonEntity | null = useMemo(() => {
    if (!selectedCourseChapter) {
      return null;
    }
    return (
      selectedCourseChapter.lessons.find((l) => l.id === selectedLessonId) ??
      selectedCourseChapter.lessons[0] ??
      null
    );
  }, [selectedCourseChapter, selectedLessonId]);

  const selectedVideo: VideoProgressDetailDto | null = useMemo(() => {
    if (!selectedChapterSummary) {
      return null;
    }
    return (
      selectedChapterSummary.videos.find((v) => v.videoId === selectedVideoId) ??
      selectedChapterSummary.videos[0] ??
      null
    );
  }, [selectedChapterSummary, selectedVideoId]);

  const handleDownloadLessonMaterial = async (material: MaterialItem) => {
    if (!learningView) {
      return;
    }
    try {
      await provider.courses.downloadMaterial(
        learningView.course.id,
        material.id,
        material.url,
        material.title,
      );
      syncLocalCounts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải tài liệu bài học.',
      );
    }
  };

  const handleDownloadSupplementMaterial = (material: MaterialItem) => {
    const resolved = resolveApiAssetUrl(material.url);
    window.open(resolved, '_blank', 'noopener,noreferrer');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-ptit-red-700" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải nội dung bài giảng...
        </span>
      </div>
    );
  }

  if (errorMsg || !learningView) {
    return (
      <EmptyState
        title="Không tải được không gian học tập"
        description={errorMsg ?? 'Không tìm thấy dữ liệu lớp học phần.'}
        action={
          <Link
            href="/student/classes"
            className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Lớp học của tôi</span>
          </Link>
        }
      />
    );
  }

  const { classInfo, course, chapters, overallVideoPercent, supplementaryMaterials } =
    learningView;
  const isClosed = classInfo.status === ClassStatus.CLOSED;

  const renderCurriculumTree = (isMobile: boolean) => (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Tổng tiến độ Video lớp</span>
          <span className="font-mono text-ptit-red-700">
            {Math.round(overallVideoPercent)}%
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all ${
              overallVideoPercent >= 80 ? 'bg-emerald-600' : 'bg-ptit-red-700'
            }`}
            style={{ width: `${Math.min(100, Math.round(overallVideoPercent))}%` }}
          />
        </div>
      </div>

      {chapters.map((chapter, idx) => {
        const gate = getQuizGateText(chapter);
        const courseChapter = course.chapters.find((c) => c.id === chapter.chapterId);
        const lessons = [...(courseChapter?.lessons ?? [])].sort(
          (a, b) => a.order - b.order,
        );
        const isCurrentChapter =
          selectedChapterSummary?.chapterId === chapter.chapterId;

        return (
          <div
            key={chapter.chapterId}
            className={`rounded-xl border p-3 transition ${
              isCurrentChapter
                ? 'border-ptit-red-300 bg-ptit-red-50/30'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedChapterId(chapter.chapterId);
                const firstLesson = lessons[0];
                if (firstLesson) {
                  setSelectedLessonId(firstLesson.id);
                  setSelectedVideoId(firstLesson.videos[0]?.id ?? '');
                }
                if (isMobile) {
                  setMobileDrawerOpen(false);
                }
              }}
              className="w-full text-left"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {idx + 1}. {chapter.chapterTitle}
                </span>
                <span className="shrink-0 font-mono text-xs font-semibold text-ptit-red-700">
                  {Math.round(chapter.percent)}%
                </span>
              </div>

              <div className="mt-1.5">
                <StatusBadge
                  tone={gate.tone}
                  withDot
                  label={gate.label}
                  className="text-[11px]"
                />
              </div>
            </button>

            <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2">
              {lessons.map((lesson) => {
                const isLessonSelected =
                  isCurrentChapter && selectedLesson?.id === lesson.id;
                return (
                  <li key={lesson.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChapterId(chapter.chapterId);
                        setSelectedLessonId(lesson.id);
                        setSelectedVideoId(lesson.videos[0]?.id ?? '');
                        if (isMobile) {
                          setMobileDrawerOpen(false);
                        }
                      }}
                      className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition ${
                        isLessonSelected
                          ? 'bg-ptit-red-700 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{lesson.title}</span>
                    </button>

                    {lesson.videos.length > 0 ? (
                      <ul className="space-y-0.5 pl-4">
                        {lesson.videos.map((v) => {
                          const vProgress = chapter.videos.find(
                            (pv) => pv.videoId === v.id,
                          );
                          const isVideoSelected =
                            selectedVideo?.videoId === v.id && isCurrentChapter;
                          return (
                            <li key={v.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChapterId(chapter.chapterId);
                                  setSelectedLessonId(lesson.id);
                                  setSelectedVideoId(v.id);
                                  if (isMobile) {
                                    setMobileDrawerOpen(false);
                                  }
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] transition ${
                                  isVideoSelected
                                    ? 'bg-ptit-red-100 font-semibold text-ptit-red-900'
                                    : 'text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  <Film className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{v.title}</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px]">
                                  {Math.round(vProgress?.percent ?? 0)}%
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );

  const selectedGate = selectedChapterSummary
    ? getQuizGateText(selectedChapterSummary)
    : null;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại Lớp học của tôi (SCR-06)</span>
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {classInfo.code}
              </span>
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng (CLOSED)' : 'Đang mở (OPEN)'}
              />
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900 sm:text-xl">
              {classInfo.name}
            </h2>
            <p className="text-xs text-slate-600">
              Khóa học: <strong>{course.title}</strong> · Giảng viên:{' '}
              <strong>{classInfo.lecturerName}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg border border-ptit-red-300 bg-ptit-red-50 px-3.5 py-2 text-xs font-semibold text-ptit-red-800 lg:hidden"
          >
            <ListTree className="h-4 w-4" />
            <span>Mục lục chương &amp; bài học</span>
          </button>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Lớp đã đóng — Chế độ chỉ xem (BR-25):</strong> Bạn vẫn có thể xem
              lại video bài giảng và tải tài liệu, nhưng hệ thống không ghi nhận thêm
              tiến độ mới.
            </span>
          </div>
        ) : null}
      </section>

      {/* Main Split: Curriculum Tree Sidebar + Player & Materials */}
      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden w-80 shrink-0 lg:block xl:w-96">
          <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <ListTree className="h-4 w-4 text-ptit-red-700" />
              <span>Cây đề cương &amp; Video Gate</span>
            </h3>
            {renderCurriculumTree(false)}
          </div>
        </aside>

        {/* Mobile Curriculum Drawer */}
        {mobileDrawerOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 h-full w-80 max-w-full overflow-y-auto bg-white p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Mục lục chương &amp; bài học
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderCurriculumTree(true)}
            </aside>
          </div>
        ) : null}

        {/* Learning Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Selected Chapter Quiz Gate Status Card */}
          {selectedChapterSummary && selectedGate ? (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    selectedChapterSummary.quizUnlocked
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {selectedChapterSummary.quizUnlocked ? (
                    <Unlock className="h-5 w-5" />
                  ) : (
                    <Lock className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {selectedChapterSummary.chapterTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {selectedChapterSummary.bypassedNoVideo ||
                    selectedChapterSummary.videoCount === 0 ? (
                      <span className="font-medium text-sky-700">
                        Chương này không có video — Không yêu cầu video (BR-04), Quiz
                        luôn mở khóa.
                      </span>
                    ) : selectedChapterSummary.quizUnlocked ? (
                      <span className="font-medium text-emerald-700">
                        Đạt {Math.round(selectedChapterSummary.percent)}% — Mở khóa
                        Quiz &gt;= {VIDEO_GATE_THRESHOLD_PERCENT}%!
                      </span>
                    ) : (
                      <span className="font-medium text-amber-800">
                        Chưa mở khóa Quiz: Bạn đã xem{' '}
                        {Math.round(selectedChapterSummary.percent)}%, cần tối thiểu{' '}
                        {VIDEO_GATE_THRESHOLD_PERCENT}%.
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge tone={selectedGate.tone} withDot label={selectedGate.label} />
            </div>
          ) : null}

          {/* Video Player or No-Video Notice */}
          {selectedVideo ? (
            <IntervalVideoPlayer
              video={selectedVideo}
              classId={classInfo.id}
              courseId={course.id}
              chapterId={selectedChapterSummary?.chapterId ?? ''}
              readOnly={isClosed}
              onProgressUpdated={handleProgressUpdated}
            />
          ) : (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-6 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-sky-700" />
              <h3 className="mt-2 text-sm font-bold text-slate-900">
                {selectedLesson
                  ? `${selectedLesson.title} — Bài học dạng tài liệu`
                  : 'Không có video trong bài học này'}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Không yêu cầu video (BR-04). Hãy đọc các tài liệu học tập bên dưới để
                nắm vững kiến thức.
              </p>
            </div>
          )}

          {/* Lesson Materials & Class Supplementary Materials */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Lesson Materials */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <FileText className="h-4 w-4 text-ptit-red-700" />
                <span>
                  Tài liệu bài học ({selectedLesson?.materials.length ?? 0})
                </span>
              </h3>

              {!selectedLesson || selectedLesson.materials.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Bài học này chưa có tài liệu đính kèm.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {selectedLesson.materials.map((mat) => (
                    <li
                      key={mat.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-900">
                          {mat.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatBytes(mat.sizeBytes)} · {mat.downloadCount} lượt tải
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadLessonMaterial(mat)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ptit-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-ptit-red-700 hover:bg-ptit-red-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Tải</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Class Supplementary Materials */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                <span>
                  Tài liệu bổ trợ của Giảng viên ({supplementaryMaterials.length})
                </span>
              </h3>

              {supplementaryMaterials.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Giảng viên chưa đăng tải tài liệu bổ trợ nào cho lớp này.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {supplementaryMaterials.map((mat) => (
                    <li
                      key={mat.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-900">
                          {mat.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatBytes(mat.sizeBytes)}
                          {mat.uploadedAt
                            ? ` · ${new Date(mat.uploadedAt).toLocaleDateString('vi-VN')}`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadSupplementMaterial(mat)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Tải</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Phase 4: Quizzes & Assignments */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Chapter Quizzes */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ClipboardCheck className="h-4 w-4 text-ptit-red-700" />
                  <span>Bài kiểm tra Quiz ({quizzes.length})</span>
                </h3>
                <span className="text-[11px] font-medium text-slate-500">
                  Video Gate {VIDEO_GATE_THRESHOLD_PERCENT}%
                </span>
              </div>

              {quizzes.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Lớp học phần này chưa có bài kiểm tra trắc nghiệm nào được mở.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {quizzes.map((quiz) => {
                    const chSummary = chapters.find(
                      (c) => c.chapterId === quiz.chapterId,
                    );
                    const isGateUnlocked = Boolean(
                      chSummary?.quizUnlocked ||
                        chSummary?.bypassedNoVideo ||
                        quiz.videoGateUnlocked ||
                        quiz.bypassedNoVideo,
                    );
                    const nowMs = Date.now();
                    const openMs = new Date(quiz.openAt).getTime();
                    const closeMs = new Date(quiz.closeAt).getTime();
                    const isInWindow =
                      quiz.status === QuizStatus.PUBLISHED &&
                      nowMs >= openMs &&
                      nowMs <= closeMs;
                    const attemptsUsed = quiz.attemptsUsed ?? 0;
                    const allowedAttempts =
                      quiz.allowedAttempts !== undefined
                        ? quiz.allowedAttempts
                        : quiz.maxAttempts;
                    const hasAttemptsLeft =
                      allowedAttempts === null ||
                      attemptsUsed < allowedAttempts ||
                      Boolean(quiz.activeAttemptId);
                    const canStart =
                      !isClosed && isGateUnlocked && isInWindow && hasAttemptsLeft;
                    const isSelectedChapterQuiz =
                      selectedChapterSummary?.chapterId === quiz.chapterId;

                    return (
                      <li
                        key={quiz.id}
                        className={`rounded-lg border p-3 text-xs ${
                          isSelectedChapterQuiz
                            ? 'border-ptit-red-200 bg-ptit-red-50/30'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-900">{quiz.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Chương: {quiz.chapterTitle} · {quiz.questionCount} câu ·{' '}
                              {quiz.durationMin} phút
                            </p>
                          </div>
                          <StatusBadge
                            tone={isGateUnlocked ? 'success' : 'warning'}
                            withDot
                            label={isGateUnlocked ? 'Đã mở khóa' : 'Khóa Video Gate'}
                          />
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          <span>
                            Lượt làm: <strong>{attemptsUsed}</strong> /{' '}
                            <strong>
                              {allowedAttempts === null ? 'Không giới hạn' : allowedAttempts}
                            </strong>
                          </span>
                          {quiz.bestScore !== null && quiz.bestScore !== undefined ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <Award className="h-3.5 w-3.5" />
                              Điểm cao nhất: {quiz.bestScore}/10
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {canStart ? (
                            <Link
                              href={`/student/classes/${classId}/quizzes/${quiz.id}/attempt${
                                quiz.activeAttemptId
                                  ? `?attemptId=${encodeURIComponent(quiz.activeAttemptId)}`
                                  : ''
                              }`}
                              className="inline-flex items-center gap-1 rounded-lg bg-ptit-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ptit-red-800"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>
                                {quiz.activeAttemptId
                                  ? 'Tiếp tục làm (SCR-11)'
                                  : 'Làm bài (SCR-11)'}
                              </span>
                            </Link>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                              <Lock className="h-3 w-3" />
                              <span>
                                {!isGateUnlocked
                                  ? `Cần ${VIDEO_GATE_THRESHOLD_PERCENT}% video`
                                  : isClosed
                                    ? 'Lớp đã đóng'
                                    : !isInWindow
                                      ? 'Ngoài thời gian mở đề'
                                      : 'Hết lượt làm bài'}
                              </span>
                            </span>
                          )}

                          <Link
                            href={`/student/classes/${classId}/quizzes/${quiz.id}/results`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Award className="h-3.5 w-3.5 text-ptit-red-700" />
                            <span>Kết quả (SCR-12)</span>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Class Assignments */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileCheck2 className="h-4 w-4 text-ptit-red-700" />
                  <span>Bài tập Tự luận ({assignments.length})</span>
                </h3>
                <span className="text-[11px] font-medium text-slate-500">
                  Nộp 1 lần duy nhất (BR-19)
                </span>
              </div>

              {assignments.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Giảng viên chưa giao bài tập tự luận nào cho lớp này.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {assignments.map((asg) => {
                    const sub = asg.mySubmission;
                    const badge = getSubmissionStatusBadge(sub?.status);
                    const deadlineLabel = new Date(asg.deadline).toLocaleString(
                      'vi-VN',
                    );

                    return (
                      <li
                        key={asg.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-900">{asg.title}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>Hạn nộp: {deadlineLabel}</span>
                            </p>
                          </div>
                          <StatusBadge
                            tone={badge.tone}
                            withDot
                            label={badge.label}
                          />
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                          {asg.isPastDeadline ? (
                            <span className="font-medium text-red-700">
                              Đã quá hạn nộp bài
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700">
                              Đang mở nộp bài
                            </span>
                          )}
                          {sub?.isPublished ? (
                            <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                              {sub.isAbsent
                                ? 'Điểm: Vắng'
                                : `Điểm: ${sub.score ?? 0}/10`}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2.5">
                          <Link
                            href={`/student/classes/${classId}/assignments/${asg.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ptit-red-800"
                          >
                            <FileCheck2 className="h-3.5 w-3.5" />
                            <span>Nộp bài / Xem điểm (SCR-14)</span>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
