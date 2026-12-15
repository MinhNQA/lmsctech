'use client';

import {
  ClassLearningViewDto,
  ClassStatus,
  LessonEntity,
  MaterialItem,
  QuizListItemDto,
  QuizStatus,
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
  FileText,
  Film,
  ListTree,
  Loader2,
  Lock,
  MessageSquareText,
  PlayCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClassForumSection } from '@/components/classes/ClassForumSection';
import { IntervalVideoPlayer } from '@/components/learning/IntervalVideoPlayer';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { resolveApiAssetUrl } from '@/lib/data-provider/rest-api.provider';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

type LearnTab = 'learn' | 'forum';

export default function StudentClassLearnPage() {
  const params = useParams<{ classId: string }>();
  const classId = params?.classId ?? '';
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [learningView, setLearningView] = useState<ClassLearningViewDto | null>(
    null,
  );
  const [quizzes, setQuizzes] = useState<QuizListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<LearnTab>('learn');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Safely read query params (?tab=forum&chapterId=...&lessonId=...) without bare useSearchParams()
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const query = new URLSearchParams(window.location.search);
    const tabParam = query.get('tab');
    if (tabParam === 'forum') {
      setActiveTab('forum');
    } else if (tabParam === 'learn') {
      setActiveTab('learn');
    }
    const chapterParam = query.get('chapterId');
    const lessonParam = query.get('lessonId');
    if (chapterParam) {
      setSelectedChapterId(chapterParam);
    }
    if (lessonParam) {
      setSelectedLessonId(lessonParam);
    }
  }, []);

  const loadLearningView = useCallback(async () => {
    if (!classId) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, quizList] = await Promise.all([
        provider.progress.getClassLearningView(classId),
        provider.quizzes.list({ classId }).catch(() => [] as QuizListItemDto[]),
      ]);
      setLearningView(data);
      setQuizzes(quizList);

      const query =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      const targetChapterId = query.get('chapterId') ?? '';
      const targetLessonId = query.get('lessonId') ?? '';

      const targetChapter =
        (targetChapterId
          ? data.chapters.find((c) => c.chapterId === targetChapterId)
          : undefined) ?? data.chapters[0];

      if (targetChapter) {
        setSelectedChapterId((prev) => targetChapterId || prev || targetChapter.chapterId);

        const courseChapter = data.course.chapters.find(
          (c) => c.id === targetChapter.chapterId,
        );
        const targetLesson =
          (targetLessonId
            ? courseChapter?.lessons.find((l) => l.id === targetLessonId)
            : undefined) ?? courseChapter?.lessons[0];

        if (targetLesson) {
          setSelectedLessonId((prev) => targetLessonId || prev || targetLesson.id);
          const matchingVideo = targetChapter.videos.find(
            (v) => v.lessonId === targetLesson.id,
          );
          const fallbackVideo = targetChapter.videos[0];
          const chosenVideoId =
            matchingVideo?.videoId ??
            targetLesson.videos[0]?.id ??
            fallbackVideo?.videoId ??
            '';
          setSelectedVideoId((prev) =>
            targetLessonId ? chosenVideoId : prev || chosenVideoId,
          );
        } else {
          const firstVideo = targetChapter.videos[0];
          if (firstVideo) {
            setSelectedLessonId((prev) => prev || firstVideo.lessonId);
            setSelectedVideoId((prev) => prev || firstVideo.videoId);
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
  }, [classId, provider.progress, provider.quizzes]);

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
    if (selectedVideoId) {
      const exact = selectedChapterSummary.videos.find(
        (v) => v.videoId === selectedVideoId,
      );
      if (exact) {
        return exact;
      }
    }
    if (selectedLesson) {
      const lessonVideo = selectedChapterSummary.videos.find(
        (v) => v.lessonId === selectedLesson.id,
      );
      if (lessonVideo) {
        return lessonVideo;
      }
      if (selectedLesson.videos.length === 0) {
        return null;
      }
    }
    return selectedChapterSummary.videos[0] ?? null;
  }, [selectedChapterSummary, selectedLesson, selectedVideoId]);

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
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Lớp học của tôi</span>
          </Link>
        }
      />
    );
  }

  const {
    classInfo,
    course,
    chapters,
    overallVideoPercent,
    completionPercent,
    passedQuizzes,
    totalQuizzes,
    isCompleted,
    supplementaryMaterials,
  } = learningView;
  const isClosed = classInfo.status === ClassStatus.CLOSED;

  const renderCurriculumTree = (isMobile: boolean) => (
    <div className="space-y-3">
      <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Tiến độ hoàn thành lớp</span>
          <span className="font-mono text-brand-700">
            {Math.round(completionPercent)}%
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-100">
          <div
            className="h-full rounded-full bg-brand-600 transition-all"
            style={{ width: `${Math.min(100, Math.round(completionPercent))}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
          <span>Video: {Math.round(overallVideoPercent)}%</span>
          <span>
            Trắc nghiệm đạt: {passedQuizzes}/{totalQuizzes}
          </span>
        </div>
      </div>

      {chapters.map((chapter, idx) => {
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
                ? 'border-brand-400 bg-brand-50/40'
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
                <span className="shrink-0 font-mono text-xs font-semibold text-brand-700">
                  {Math.round(chapter.percent)}%
                </span>
              </div>

              <p className="mt-1 text-[11px] text-slate-500">
                {chapter.bypassedNoVideo || chapter.videoCount === 0
                  ? 'Chương tài liệu'
                  : `${Math.round(chapter.percent)}% đã xem`}
              </p>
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
                          ? 'bg-brand-600 text-white'
                          : 'text-slate-700 hover:bg-brand-50'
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
                                    ? 'bg-brand-100 font-semibold text-brand-900'
                                    : 'text-slate-600 hover:bg-brand-50'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  <Film className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{v.title}</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px]">
                                  {Math.round(vProgress?.percent ?? 0)}% đã xem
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

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)] sm:p-5">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <Link
              href="/student/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại Lớp học của tôi</span>
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                {classInfo.code}
              </span>
              {classInfo.year ? (
                <span className="rounded-lg border border-sun-200 bg-sun-100 px-2 py-0.5 text-[11px] font-semibold text-sun-800">
                  Năm {classInfo.year}
                </span>
              ) : null}
              <StatusBadge
                tone={isCompleted ? 'success' : 'warning'}
                withDot
                label={isCompleted ? 'Đã hoàn thành' : 'Đang học'}
              />
              <StatusBadge
                tone={isClosed ? 'neutral' : 'brand'}
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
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

          {activeTab === 'learn' ? (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-brand-300 bg-brand-50 px-3.5 py-2 text-xs font-semibold text-brand-800 lg:hidden"
            >
              <ListTree className="h-4 w-4" />
              <span>Mục lục chương &amp; bài học</span>
            </button>
          ) : null}
        </div>

        {/* Designo Tab Switcher */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-brand-100 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('learn')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'learn'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'border border-brand-200 bg-brand-50/40 text-brand-800 hover:bg-brand-100'
            }`}
          >
            <PlayCircle className="h-4 w-4" />
            <span>Bài học &amp; Trắc nghiệm</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('forum')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === 'forum'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'border border-brand-200 bg-brand-50/40 text-brand-800 hover:bg-brand-100'
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
            <span>Diễn đàn / Thông báo</span>
          </button>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Lock className="h-4 w-4 shrink-0 text-sun-700" />
            <span>
              <strong>Lớp đã đóng — Chế độ chỉ xem:</strong> Bạn vẫn có thể xem
              lại video bài giảng, tải tài liệu và đọc diễn đàn, nhưng hệ thống không ghi nhận thêm
              tiến độ mới.
            </span>
          </div>
        ) : null}
      </section>

      {activeTab === 'forum' ? (
        <ClassForumSection classId={classId} mode="student" isClosed={isClosed} />
      ) : (
        /* Main Split: Curriculum Tree Sidebar + Player & Materials */
        <div className="flex flex-col gap-5 lg:flex-row">
          {/* Desktop Sidebar */}
          <aside className="hidden w-80 shrink-0 lg:block xl:w-96">
            <div className="sticky top-4 rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <ListTree className="h-4 w-4 text-brand-600" />
                <span>Đề cương &amp; Tiến độ video</span>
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
            {/* Selected Chapter Video Progress Card */}
            {selectedChapterSummary ? (
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)] sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      selectedChapterSummary.quizUnlocked ||
                      selectedChapterSummary.bypassedNoVideo ||
                      selectedChapterSummary.videoCount === 0
                        ? 'bg-brand-100 text-brand-700'
                        : 'bg-sun-100 text-sun-800'
                    }`}
                  >
                    {selectedChapterSummary.quizUnlocked ||
                    selectedChapterSummary.bypassedNoVideo ||
                    selectedChapterSummary.videoCount === 0 ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {selectedChapterSummary.chapterTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {selectedChapterSummary.bypassedNoVideo ||
                      selectedChapterSummary.videoCount === 0 ? (
                        <span className="font-medium text-brand-700">
                          Chương này không có video — Bạn có thể xem tài liệu và làm bài kiểm tra bất cứ lúc nào.
                        </span>
                      ) : selectedChapterSummary.quizUnlocked ? (
                        <span className="font-medium text-brand-700">
                          Đã xem {Math.round(selectedChapterSummary.percent)}% video — Đủ điều kiện làm bài kiểm tra của chương!
                        </span>
                      ) : (
                        <span className="font-medium text-sun-800">
                          Đã xem {Math.round(selectedChapterSummary.percent)}% video. Hãy xem tối thiểu{' '}
                          {VIDEO_GATE_THRESHOLD_PERCENT}% để hoàn thành video chương và làm bài kiểm tra.
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  tone={
                    selectedChapterSummary.bypassedNoVideo ||
                    selectedChapterSummary.videoCount === 0
                      ? 'info'
                      : selectedChapterSummary.quizUnlocked
                        ? 'success'
                        : 'warning'
                  }
                  withDot
                  label={
                    selectedChapterSummary.bypassedNoVideo ||
                    selectedChapterSummary.videoCount === 0
                      ? 'Chương tài liệu'
                      : `${Math.round(selectedChapterSummary.percent)}% đã xem`
                  }
                />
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
              <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-6 text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-brand-600" />
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  {selectedLesson
                    ? `${selectedLesson.title} — Bài học dạng tài liệu`
                    : 'Không có video trong bài học này'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Bài học này không yêu cầu xem video. Hãy đọc các tài liệu học tập bên dưới để
                  nắm vững kiến thức.
                </p>
              </div>
            )}

            {/* Lesson Materials & Class Supplementary Materials */}
            <div className="grid gap-5 md:grid-cols-2">
              {/* Lesson Materials */}
              <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileText className="h-4 w-4 text-brand-600" />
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
                        className="flex items-center justify-between gap-2 rounded-xl border border-brand-100 bg-brand-50/40 p-2.5 text-xs"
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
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
              <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-brand-600" />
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
                        className="flex items-center justify-between gap-2 rounded-xl border border-sun-200 bg-sun-50/50 p-2.5 text-xs"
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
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

            {/* Chapter Quizzes */}
            <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ClipboardCheck className="h-4 w-4 text-brand-600" />
                  <span>Bài kiểm tra trắc nghiệm ({quizzes.length})</span>
                </h3>
                <span className="rounded-full bg-sun-100 px-2.5 py-0.5 text-[11px] font-medium text-sun-800">
                  Cần xem ≥ {VIDEO_GATE_THRESHOLD_PERCENT}% video chương &amp; đạt &gt; 50% điểm
                </span>
              </div>

              {quizzes.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Lớp học phần này chưa có bài kiểm tra trắc nghiệm nào được mở.
                </p>
              ) : (
                <ul className="mt-3 grid gap-3 md:grid-cols-2">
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
                    const isLecturerLocked = Boolean(quiz.isLockedForCurrentStudent);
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
                      !isClosed &&
                      !isLecturerLocked &&
                      isGateUnlocked &&
                      isInWindow &&
                      hasAttemptsLeft;
                    const isSelectedChapterQuiz =
                      selectedChapterSummary?.chapterId === quiz.chapterId;

                    const lockReasonMessage = isLecturerLocked
                      ? quiz.lockReason ||
                        'Bài kiểm tra này hiện đang bị giảng viên khóa.'
                      : !isGateUnlocked
                        ? `Bạn cần xem tối thiểu ${VIDEO_GATE_THRESHOLD_PERCENT}% thời lượng video của chương này trước khi làm bài kiểm tra.`
                        : isClosed
                          ? 'Lớp học phần đã đóng, không thể thực hiện bài kiểm tra.'
                          : !isInWindow
                            ? 'Bài kiểm tra hiện chưa mở hoặc đã hết thời gian mở đề.'
                            : 'Bạn đã sử dụng hết số lượt làm bài cho phép.';

                    const scorePct =
                      quiz.scorePercent !== null && quiz.scorePercent !== undefined
                        ? Math.round(quiz.scorePercent)
                        : quiz.bestScore !== null && quiz.bestScore !== undefined
                          ? Math.round((quiz.bestScore / 10) * 100)
                          : null;

                    return (
                      <li
                        key={quiz.id}
                        className={`rounded-xl border p-3.5 text-xs ${
                          isSelectedChapterQuiz
                            ? 'border-brand-300 bg-brand-50/40'
                            : 'border-slate-200 bg-slate-50/50'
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isLecturerLocked ? (
                              <StatusBadge
                                tone="danger"
                                withDot
                                label="Đang bị khóa"
                              />
                            ) : null}
                            <StatusBadge
                              tone={
                                quiz.passed
                                  ? 'success'
                                  : attemptsUsed > 0
                                    ? 'warning'
                                    : 'neutral'
                              }
                              withDot
                              label={
                                quiz.passed
                                  ? 'Đã hoàn thành'
                                  : attemptsUsed > 0
                                    ? 'Chưa đạt'
                                    : 'Chưa làm'
                              }
                            />
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          <span>
                            Lượt làm: <strong>{attemptsUsed}</strong> /{' '}
                            <strong>
                              {allowedAttempts === null ? 'Không giới hạn' : allowedAttempts}
                            </strong>
                          </span>
                          {quiz.bestScore !== null && quiz.bestScore !== undefined ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                              <Award className="h-3.5 w-3.5" />
                              Cao nhất: {quiz.bestScore}/10
                              {scorePct !== null ? ` (${scorePct}%)` : ''}
                            </span>
                          ) : null}
                        </div>

                        {isLecturerLocked && quiz.lockReason ? (
                          <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                            {quiz.lockReason}
                          </p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {canStart ? (
                            <Link
                              href={`/student/classes/${classId}/quizzes/${quiz.id}/attempt${
                                quiz.activeAttemptId
                                  ? `?attemptId=${encodeURIComponent(quiz.activeAttemptId)}`
                                  : ''
                              }`}
                              className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>
                                {quiz.activeAttemptId
                                  ? 'Tiếp tục làm bài'
                                  : 'Làm bài ngay'}
                              </span>
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                toast.error(
                                  lockReasonMessage,
                                  isLecturerLocked
                                    ? 'Bài kiểm tra đang bị khóa'
                                    : 'Không thể bắt đầu làm bài',
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
                                isLecturerLocked
                                  ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                  : 'border-sun-300 bg-sun-50 text-sun-800 hover:bg-sun-100'
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                              <span>
                                {isLecturerLocked
                                  ? 'Đang bị khóa'
                                  : !isGateUnlocked
                                    ? `Cần ${VIDEO_GATE_THRESHOLD_PERCENT}% video`
                                    : isClosed
                                      ? 'Lớp đã đóng'
                                      : !isInWindow
                                        ? 'Ngoài thời gian mở đề'
                                        : 'Hết lượt làm bài'}
                              </span>
                            </button>
                          )}

                          <Link
                            href={`/student/classes/${classId}/quizzes/${quiz.id}/results`}
                            className="inline-flex items-center gap-1 rounded-xl border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                          >
                            <Award className="h-3.5 w-3.5 text-brand-600" />
                            <span>Kết quả</span>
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
      )}
    </div>
  );
}
