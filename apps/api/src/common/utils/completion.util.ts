import {
  AttemptStatus,
  QUIZ_PASS_SCORE_MIN_EXCLUSIVE,
  VIDEO_GATE_THRESHOLD_PERCENT,
  type CourseEntity,
  type QuizAttemptEntity,
  type QuizEntity,
  type VideoItem,
  type VideoProgressEntity,
} from '@lms/shared';
import { computeChapterWatchSummary } from './video-intervals.util';

export interface ClassCompletionSummary {
  totalVideos: number;
  completedVideos: number;
  videoCompletionPercent: number;
  totalQuizzes: number;
  passedQuizzes: number;
  quizCompletionPercent: number;
  completionPercent: number;
  isCompleted: boolean;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeClassTitle(rawName: string): string {
  const cleaned = rawName
    .replace(/\s*[-–—]\s*nhóm\s+sẵn\s+sàng\s+đóng\s+lớp\s*$/iu, '')
    .replace(/\s*nhóm\s+sẵn\s+sàng\s+đóng\s+lớp\s*$/iu, '')
    .trim();
  return cleaned || rawName;
}

export function extractYearFromTermCode(
  termCode: string | undefined,
  fallbackYear?: number,
): number {
  if (typeof fallbackYear === 'number' && Number.isInteger(fallbackYear) && fallbackYear >= 2000 && fallbackYear <= 2100) {
    return fallbackYear;
  }
  const match = (termCode ?? '').match(/\b(20\d{2}|2100)\b/);
  if (match) {
    return Number(match[1]);
  }
  return new Date().getFullYear();
}

export function isQuizPassed(bestScore: number | null | undefined): boolean {
  return (
    typeof bestScore === 'number' &&
    Number.isFinite(bestScore) &&
    bestScore > QUIZ_PASS_SCORE_MIN_EXCLUSIVE
  );
}

export function collectCourseVideos(course: CourseEntity | undefined | null): VideoItem[] {
  if (!course) {
    return [];
  }
  const videos: VideoItem[] = [];
  const chapters = [...(course.chapters ?? [])].sort((a, b) => a.order - b.order);
  for (const chapter of chapters) {
    const lessons = [...(chapter.lessons ?? [])].sort((a, b) => a.order - b.order);
    for (const lesson of lessons) {
      videos.push(...(lesson.videos ?? []));
    }
  }
  return videos;
}

export function computeQuizBestScoreFromAttempts(
  attempts: readonly QuizAttemptEntity[],
): number | null {
  const scores = attempts
    .filter(
      (a) =>
        a.status === AttemptStatus.DA_NOP &&
        typeof a.score === 'number' &&
        Number.isFinite(a.score),
    )
    .map((a) => a.score as number);
  if (scores.length === 0) {
    return null;
  }
  return Math.max(...scores);
}

export function computeClassCompletion(
  videos: readonly Pick<VideoItem, 'id' | 'durationSec'>[],
  progressRecords: readonly Pick<
    VideoProgressEntity,
    'videoId' | 'watchedIntervals' | 'durationSec' | 'watchedSec'
  >[],
  publishedQuizzes: readonly Pick<QuizEntity, 'id'>[],
  quizAttempts: readonly QuizAttemptEntity[],
): ClassCompletionSummary {
  const validVideos = (videos ?? []).filter(
    (v) => Number.isFinite(Number(v.durationSec)) && Number(v.durationSec) > 0,
  );
  const totalVideos = validVideos.length;

  let completedVideos = 0;
  let sumVideoContrib = 0;

  for (const video of validVideos) {
    const watchSummary = computeChapterWatchSummary([video], progressRecords);
    const pct = Math.max(0, Math.min(100, watchSummary.percent));
    if (pct >= VIDEO_GATE_THRESHOLD_PERCENT) {
      completedVideos += 1;
      sumVideoContrib += 1;
    } else {
      sumVideoContrib += pct / VIDEO_GATE_THRESHOLD_PERCENT;
    }
  }

  const totalQuizzes = (publishedQuizzes ?? []).length;
  let passedQuizzes = 0;

  for (const quiz of publishedQuizzes ?? []) {
    const attemptsForQuiz = (quizAttempts ?? []).filter((a) => a.quizId === quiz.id);
    const bestScore = computeQuizBestScoreFromAttempts(attemptsForQuiz);
    if (isQuizPassed(bestScore)) {
      passedQuizzes += 1;
    }
  }

  const videoCompletionPercent =
    totalVideos > 0 ? roundToTwo((sumVideoContrib / totalVideos) * 100) : 100;
  const quizCompletionPercent =
    totalQuizzes > 0 ? roundToTwo((passedQuizzes / totalQuizzes) * 100) : 100;

  const totalUnits = totalVideos + totalQuizzes;
  const completionPercent =
    totalUnits > 0
      ? Math.min(
          100,
          roundToTwo(((sumVideoContrib + passedQuizzes) / totalUnits) * 100),
        )
      : 100;

  const isCompleted =
    completedVideos === totalVideos && passedQuizzes === totalQuizzes;

  return {
    totalVideos,
    completedVideos,
    videoCompletionPercent,
    totalQuizzes,
    passedQuizzes,
    quizCompletionPercent,
    completionPercent,
    isCompleted,
  };
}
