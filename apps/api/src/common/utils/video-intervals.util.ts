import {
  VIDEO_GATE_THRESHOLD_PERCENT,
  type VideoItem,
  type VideoProgressEntity,
  type WatchedInterval,
} from '@lms/shared';

export interface MergedWatchResult {
  watchedIntervals: WatchedInterval[];
  watchedSec: number;
  percent: number;
}

export interface ChapterWatchSummary {
  totalDurationSec: number;
  totalWatchedSec: number;
  percent: number;
  unlocked: boolean;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function mergeWatchedIntervals(
  intervals: readonly WatchedInterval[],
  durationSec: number,
): MergedWatchResult {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return {
      watchedIntervals: [],
      watchedSec: 0,
      percent: 0,
    };
  }

  const normalized: WatchedInterval[] = [];
  for (const pair of intervals ?? []) {
    if (!Array.isArray(pair) || pair.length < 2) {
      continue;
    }
    const rawStart = Number(pair[0]);
    const rawEnd = Number(pair[1]);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) {
      continue;
    }
    const start = Math.max(0, Math.min(durationSec, rawStart));
    const end = Math.max(0, Math.min(durationSec, rawEnd));
    if (end > start) {
      normalized.push([start, end]);
    }
  }

  if (normalized.length === 0) {
    return {
      watchedIntervals: [],
      watchedSec: 0,
      percent: 0,
    };
  }

  normalized.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));

  const merged: WatchedInterval[] = [[normalized[0][0], normalized[0][1]]];
  for (let i = 1; i < normalized.length; i += 1) {
    const [start, end] = normalized[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      if (end > last[1]) {
        last[1] = end;
      }
    } else {
      merged.push([start, end]);
    }
  }

  const rawSum = merged.reduce((acc, [start, end]) => acc + (end - start), 0);
  const watchedSec = Math.min(durationSec, roundToTwo(rawSum));
  const percent = Math.min(100, roundToTwo((watchedSec / durationSec) * 100));

  return {
    watchedIntervals: merged,
    watchedSec,
    percent,
  };
}

export function computeChapterWatchSummary(
  videos: readonly Pick<VideoItem, 'id' | 'durationSec'>[],
  progressList: readonly Pick<
    VideoProgressEntity,
    'videoId' | 'watchedIntervals' | 'durationSec' | 'watchedSec'
  >[],
): ChapterWatchSummary {
  if (!videos || videos.length === 0) {
    return {
      totalDurationSec: 0,
      totalWatchedSec: 0,
      percent: 100,
      unlocked: true,
    };
  }

  const progressByVideo = new Map<
    string,
    Pick<
      VideoProgressEntity,
      'videoId' | 'watchedIntervals' | 'durationSec' | 'watchedSec'
    >[]
  >();

  for (const progress of progressList ?? []) {
    const list = progressByVideo.get(progress.videoId) ?? [];
    list.push(progress);
    progressByVideo.set(progress.videoId, list);
  }

  let totalDurationSec = 0;
  let totalWatchedSec = 0;

  for (const video of videos) {
    const duration = Number(video.durationSec);
    if (!Number.isFinite(duration) || duration <= 0) {
      continue;
    }
    totalDurationSec += duration;

    const entries = progressByVideo.get(video.id) ?? [];
    if (entries.length === 0) {
      continue;
    }

    const combinedIntervals: WatchedInterval[] = [];
    for (const entry of entries) {
      if (Array.isArray(entry.watchedIntervals)) {
        combinedIntervals.push(...entry.watchedIntervals);
      }
    }

    if (combinedIntervals.length > 0) {
      const merged = mergeWatchedIntervals(combinedIntervals, duration);
      totalWatchedSec += merged.watchedSec;
    } else {
      const maxWatched = Math.max(
        0,
        ...entries.map((entry) =>
          Number.isFinite(entry.watchedSec) ? entry.watchedSec : 0,
        ),
      );
      totalWatchedSec += Math.min(duration, maxWatched);
    }
  }

  if (totalDurationSec <= 0) {
    return {
      totalDurationSec: 0,
      totalWatchedSec: 0,
      percent: 100,
      unlocked: true,
    };
  }

  const clampedWatched = Math.min(totalDurationSec, roundToTwo(totalWatchedSec));
  const percent = Math.min(
    100,
    roundToTwo((clampedWatched / totalDurationSec) * 100),
  );

  return {
    totalDurationSec,
    totalWatchedSec: clampedWatched,
    percent,
    unlocked: percent >= VIDEO_GATE_THRESHOLD_PERCENT,
  };
}

export function isChapterQuizUnlocked(
  videos: readonly Pick<VideoItem, 'id' | 'durationSec'>[],
  progressList: readonly Pick<
    VideoProgressEntity,
    'videoId' | 'watchedIntervals' | 'durationSec' | 'watchedSec'
  >[],
): boolean {
  return computeChapterWatchSummary(videos, progressList).unlocked;
}
