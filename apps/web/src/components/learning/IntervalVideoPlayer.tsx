'use client';

import {
  UpdateVideoProgressResponseDto,
  VideoProgressDetailDto,
  WatchedInterval,
} from '@lms/shared';
import {
  CheckCircle2,
  Clock,
  FastForward,
  Loader2,
  Play,
  RefreshCw,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatDurationSec } from '@/lib/format';

const SEEK_JUMP_THRESHOLD_SEC = 2.5;
const SYNC_INTERVAL_MS = 10_000;

interface IntervalVideoPlayerProps {
  video: VideoProgressDetailDto;
  classId: string;
  courseId: string;
  chapterId: string;
  readOnly?: boolean;
  onProgressUpdated: (response: UpdateVideoProgressResponseDto) => void;
}

function findNextDemoInterval(
  watchedIntervals: readonly WatchedInterval[],
  durationSec: number,
): WatchedInterval | null {
  if (durationSec <= 0) {
    return null;
  }
  const sorted = [...watchedIntervals]
    .map(([s, e]) => [Math.max(0, s), Math.min(durationSec, e)] as WatchedInterval)
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);

  let cursor = 0;
  for (const [start, end] of sorted) {
    if (start - cursor >= 0.5) {
      const segEnd = Math.min(start, cursor + 20);
      return [Number(cursor.toFixed(2)), Number(segEnd.toFixed(2))];
    }
    if (end > cursor) {
      cursor = end;
    }
  }

  if (durationSec - cursor >= 0.5) {
    const segEnd = Math.min(durationSec, cursor + 20);
    return [Number(cursor.toFixed(2)), Number(segEnd.toFixed(2))];
  }

  return null;
}

export function IntervalVideoPlayer({
  video,
  classId,
  courseId,
  chapterId,
  readOnly = false,
  onProgressUpdated,
}: IntervalVideoPlayerProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const segmentStartRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(video.lastPositionSec || 0);
  const pendingIntervalsRef = useRef<WatchedInterval[]>([]);
  const restoredVideoIdRef = useRef<string | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const syncingRef = useRef<boolean>(false);

  const [syncing, setSyncing] = useState(false);
  const [lastSyncText, setLastSyncText] = useState<string | null>(null);

  // Reset tracking refs when switching videos
  useEffect(() => {
    segmentStartRef.current = null;
    lastTimeRef.current = video.lastPositionSec || 0;
    pendingIntervalsRef.current = [];
    restoredVideoIdRef.current = null;
    isPlayingRef.current = false;
  }, [video.videoId, video.lastPositionSec]);

  const flushActiveSegment = useCallback(() => {
    if (segmentStartRef.current === null) {
      return;
    }
    const start = segmentStartRef.current;
    const end = lastTimeRef.current;
    if (end > start + 0.25) {
      pendingIntervalsRef.current.push([
        Number(start.toFixed(2)),
        Number(end.toFixed(2)),
      ]);
    }
    segmentStartRef.current = null;
  }, []);

  const syncProgressNow = useCallback(
    async (explicitIntervals?: WatchedInterval[], explicitPosition?: number) => {
      if (readOnly || syncingRef.current) {
        return;
      }

      if (!explicitIntervals) {
        flushActiveSegment();
        // If video is still playing, reopen segment from current position
        if (isPlayingRef.current && videoRef.current) {
          const cur = videoRef.current.currentTime;
          segmentStartRef.current = cur;
          lastTimeRef.current = cur;
        }
      }

      const batch = explicitIntervals ?? pendingIntervalsRef.current.splice(0);
      if (batch.length === 0) {
        return;
      }

      const rawPos =
        explicitPosition ??
        videoRef.current?.currentTime ??
        lastTimeRef.current ??
        video.lastPositionSec;
      const effectiveDuration =
        video.durationSec > 0
          ? video.durationSec
          : Math.round(videoRef.current?.duration || 0);
      const clampedPos = Math.max(
        0,
        Math.min(effectiveDuration || rawPos, Number(rawPos.toFixed(2))),
      );

      syncingRef.current = true;
      setSyncing(true);
      try {
        const res = await provider.progress.updateVideoProgress(video.videoId, {
          classId,
          courseId,
          chapterId,
          intervals: batch,
          lastPositionSec: clampedPos,
          durationSec: effectiveDuration > 0 ? effectiveDuration : undefined,
        });
        syncLocalCounts();
        setLastSyncText(
          `Đã đồng bộ lúc ${new Date().toLocaleTimeString('vi-VN')}`,
        );
        onProgressUpdated(res);
      } catch (error) {
        // Re-queue intervals so progress isn't lost on transient failure
        if (!explicitIntervals) {
          pendingIntervalsRef.current.unshift(...batch);
        }
        if (error instanceof ClientApiError) {
          toast.error(error.message);
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [
      chapterId,
      classId,
      courseId,
      flushActiveSegment,
      onProgressUpdated,
      provider.progress,
      readOnly,
      syncLocalCounts,
      toast,
      video.durationSec,
      video.lastPositionSec,
      video.videoId,
    ],
  );

  // Periodic 10s sync while playing
  useEffect(() => {
    if (readOnly) {
      return;
    }
    const timer = window.setInterval(() => {
      if (isPlayingRef.current) {
        void syncProgressNow();
      }
    }, SYNC_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [readOnly, syncProgressNow]);

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el || restoredVideoIdRef.current === video.videoId) {
      return;
    }
    restoredVideoIdRef.current = video.videoId;
    const resumeAt = video.lastPositionSec || 0;
    const maxPos = el.duration > 1 ? el.duration - 0.5 : el.duration;
    if (resumeAt > 0 && resumeAt < maxPos) {
      el.currentTime = resumeAt;
      lastTimeRef.current = resumeAt;
    }
  };

  const handlePlay = () => {
    const el = videoRef.current;
    if (!el) {
      return;
    }
    isPlayingRef.current = true;
    segmentStartRef.current = el.currentTime;
    lastTimeRef.current = el.currentTime;
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !isPlayingRef.current) {
      return;
    }
    const current = el.currentTime;
    const prev = lastTimeRef.current;
    const delta = current - prev;

    // Seek detected (> 2.5s jump or backward jump): flush previous segment & reset without counting jump
    if (Math.abs(delta) > SEEK_JUMP_THRESHOLD_SEC || delta < -0.5) {
      flushActiveSegment();
      segmentStartRef.current = current;
      lastTimeRef.current = current;
      return;
    }

    if (current > prev) {
      lastTimeRef.current = current;
    }
  };

  const handleSeeking = () => {
    const el = videoRef.current;
    if (!el) {
      return;
    }
    flushActiveSegment();
    lastTimeRef.current = el.currentTime;
    if (isPlayingRef.current) {
      segmentStartRef.current = el.currentTime;
    }
  };

  const handlePause = () => {
    isPlayingRef.current = false;
    void syncProgressNow();
  };

  const handleEnded = () => {
    isPlayingRef.current = false;
    if (videoRef.current) {
      lastTimeRef.current = videoRef.current.duration || lastTimeRef.current;
    }
    void syncProgressNow();
  };

  const handleDemoWatch20s = async () => {
    if (readOnly) {
      return;
    }
    const duration =
      video.durationSec > 0
        ? video.durationSec
        : Math.round(videoRef.current?.duration || 100);
    const nextInterval = findNextDemoInterval(video.watchedIntervals, duration);
    if (!nextInterval) {
      toast.info('Video này đã đạt 100% thời lượng xem.');
      return;
    }

    if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
      videoRef.current.currentTime = Math.min(
        videoRef.current.duration,
        nextInterval[1],
      );
    }

    await syncProgressNow([nextInterval], nextInterval[1]);
    toast.success(
      `Đã ghi nhận đoạn xem [${Math.round(nextInterval[0])}s – ${Math.round(nextInterval[1])}s] (+${Math.round(nextInterval[1] - nextInterval[0])}s).`,
    );
  };

  const effectiveDuration = Math.max(1, video.durationSec || 1);
  const percent = Math.min(100, Math.max(0, Math.round(video.percent)));

  return (
    <div className="space-y-4">
      {/* HTML5 Video Element */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm">
        <video
          key={video.videoId}
          ref={videoRef}
          src={video.url}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={handlePlay}
          onTimeUpdate={handleTimeUpdate}
          onSeeking={handleSeeking}
          onPause={handlePause}
          onEnded={handleEnded}
          className="aspect-video w-full bg-black"
        />
      </div>

      {/* Player Controls & Interval Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Play className="h-4 w-4 text-ptit-red-700" />
              <h3 className="text-sm font-bold text-slate-900">{video.title}</h3>
              {percent >= 80 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Đạt ≥ 80%
                </span>
              ) : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Đã xem: <strong className="text-slate-800">{Math.round(video.watchedSec)}s</strong> /{' '}
                {formatDurationSec(video.durationSec)} ({video.durationSec}s)
              </span>
              <span>
                Vị trí dừng gần nhất:{' '}
                <strong className="font-mono text-slate-700">
                  {Math.round(video.lastPositionSec)}s
                </strong>
              </span>
              {lastSyncText ? (
                <span className="text-emerald-700">{lastSyncText}</span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly ? (
              <>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncProgressNow()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {syncing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Đồng bộ ngay</span>
                </button>
                <button
                  type="button"
                  disabled={syncing || percent >= 100}
                  onClick={() => void handleDemoWatch20s()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-ptit-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>+20s xem thực tế (Demo)</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Visual Watched Intervals Timeline */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Bản đồ các đoạn đã xem thực tế (Interval Merging · Tua nhanh không tính)</span>
            <span className="font-mono text-ptit-red-700">{video.percent.toFixed(0)}%</span>
          </div>

          <div className="relative mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200">
            {video.watchedIntervals.map(([start, end], idx) => {
              const leftPct = Math.max(0, Math.min(100, (start / effectiveDuration) * 100));
              const widthPct = Math.max(
                0.5,
                Math.min(100 - leftPct, ((end - start) / effectiveDuration) * 100),
              );
              return (
                <div
                  key={`${start}-${end}-${idx}`}
                  title={`[${Math.round(start)}s – ${Math.round(end)}s]`}
                  className="absolute top-0 h-full bg-emerald-600 transition-all"
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                />
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {video.watchedIntervals.length === 0 ? (
              <span className="text-[11px] text-slate-400">
                Chưa có đoạn xem nào được ghi nhận. Phát video hoặc nhấn &quot;+20s xem thực tế (Demo)&quot;.
              </span>
            ) : (
              video.watchedIntervals.map(([start, end], idx) => (
                <span
                  key={`${start}-${end}-${idx}`}
                  className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800"
                >
                  [{Math.round(start)}s – {Math.round(end)}s]
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
