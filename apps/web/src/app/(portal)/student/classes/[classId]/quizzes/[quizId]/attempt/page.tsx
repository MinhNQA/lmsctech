'use client';

import {
  AttemptStatus,
  QuizAttemptRuntimeDto,
  SaveQuizAnswerItemDto,
  STORAGE_KEY_PREFIX,
} from '@lms/shared';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudOff,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatCountdownSec } from '@/lib/format';

/**
 * NOTE (BR-13 / AC-03):
 * SCR-11 intentionally implements ZERO tab-switch, visibilitychange, or window blur
 * monitoring, warnings, or penalties.
 */

type SyncStatus = 'saved' | 'saving' | 'pending_retry';

interface LocalQuizDraft {
  answers: Record<string, string>;
  updatedAt: string;
}

function getDraftStorageKey(attemptId: string): string {
  return `${STORAGE_KEY_PREFIX}quiz_draft_${attemptId}`;
}

function readLocalDraft(attemptId: string): LocalQuizDraft | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(attemptId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as LocalQuizDraft;
    if (parsed && typeof parsed.answers === 'object') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalDraft(attemptId: string, answers: Record<string, string>): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const payload: LocalQuizDraft = {
      answers,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      getDraftStorageKey(attemptId),
      JSON.stringify(payload),
    );
  } catch {
    // Ignore localStorage quota issues for transient draft
  }
}

function clearLocalDraft(attemptId: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(getDraftStorageKey(attemptId));
  } catch {
    // Ignore
  }
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function StudentQuizAttemptPage() {
  const params = useParams<{ classId: string; quizId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const classId = params?.classId ?? '';
  const quizId = params?.quizId ?? '';
  const requestedAttemptId = searchParams?.get('attemptId') ?? '';

  const [runtime, setRuntime] = useState<QuizAttemptRuntimeDto | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showAllMode, setShowAllMode] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Refs for clock skew & reconnect-safe autosave
  const clockOffsetMsRef = useRef<number>(0);
  const serverEndsAtMsRef = useRef<number>(0);
  const answersRef = useRef<Record<string, string>>({});
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSubmittedRef = useRef<boolean>(false);
  const attemptIdRef = useRef<string>('');

  const toAnswerItems = useCallback(
    (map: Record<string, string>): SaveQuizAnswerItemDto[] =>
      Object.entries(map)
        .filter(([, optionId]) => Boolean(optionId))
        .map(([questionId, optionId]) => ({ questionId, optionId })),
    [],
  );

  const flushAnswersToServer = useCallback(
    async (overrideMap?: Record<string, string>) => {
      const attemptId = attemptIdRef.current;
      if (!attemptId || autoSubmittedRef.current) {
        return;
      }
      const targetMap = overrideMap ?? answersRef.current;
      setSyncStatus('saving');
      try {
        const res = await provider.quizzes.saveAnswers(attemptId, {
          answers: toAnswerItems(targetMap),
          idempotencyKey: createIdempotencyKey(),
        });
        clockOffsetMsRef.current =
          new Date(res.serverNow).getTime() - Date.now();
        serverEndsAtMsRef.current =
          new Date(res.serverNow).getTime() + res.remainingSec * 1000;
        setRemainingSec(Math.max(0, Math.floor(res.remainingSec)));

        if (res.autoSubmitted || res.status === AttemptStatus.DA_NOP) {
          autoSubmittedRef.current = true;
          clearLocalDraft(attemptId);
          syncLocalCounts();
          toast.info('Bài làm đã hết giờ và được hệ thống tự động nộp.');
          router.replace(
            `/student/classes/${classId}/quizzes/${quizId}/results?attemptId=${encodeURIComponent(attemptId)}`,
          );
          return;
        }
        setSyncStatus('saved');
        if (retryTimerRef.current) {
          clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
      } catch (error) {
        if (
          error instanceof ClientApiError &&
          error.code === 'ATTEMPT_ALREADY_SUBMITTED'
        ) {
          autoSubmittedRef.current = true;
          clearLocalDraft(attemptId);
          router.replace(
            `/student/classes/${classId}/quizzes/${quizId}/results?attemptId=${encodeURIComponent(attemptId)}`,
          );
          return;
        }
        setSyncStatus('pending_retry');
        if (!retryTimerRef.current) {
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            void flushAnswersToServer();
          }, 5000);
        }
      }
    },
    [classId, provider.quizzes, quizId, router, syncLocalCounts, toast, toAnswerItems],
  );

  // Load / start or resume attempt
  useEffect(() => {
    if (!quizId) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    const initAttempt = async () => {
      try {
        const data = requestedAttemptId
          ? await provider.quizzes.resumeAttempt(requestedAttemptId)
          : await provider.quizzes.startAttempt(quizId);

        if (cancelled) {
          return;
        }

        if (data.attempt.status === AttemptStatus.DA_NOP) {
          clearLocalDraft(data.attempt.id);
          router.replace(
            `/student/classes/${classId}/quizzes/${quizId}/results?attemptId=${encodeURIComponent(data.attempt.id)}`,
          );
          return;
        }

        setRuntime(data);
        attemptIdRef.current = data.attempt.id;

        const serverNowMs = new Date(data.serverNow).getTime();
        clockOffsetMsRef.current = serverNowMs - Date.now();
        serverEndsAtMsRef.current =
          data.attempt.serverEndsAt &&
          !Number.isNaN(new Date(data.attempt.serverEndsAt).getTime())
            ? new Date(data.attempt.serverEndsAt).getTime()
            : serverNowMs + data.remainingSec * 1000;
        setRemainingSec(Math.max(0, Math.floor(data.remainingSec)));

        // Merge server saved answers with newer local draft cache if present
        const serverMap: Record<string, string> = {};
        for (const ans of data.attempt.answers ?? []) {
          serverMap[ans.questionId] = ans.optionId;
        }
        const localDraft = readLocalDraft(data.attempt.id);
        const attemptUpdatedMs = new Date(data.attempt.updatedAt).getTime();
        const localUpdatedMs = localDraft
          ? new Date(localDraft.updatedAt).getTime()
          : 0;
        const merged =
          localDraft && localUpdatedMs > attemptUpdatedMs
            ? { ...serverMap, ...localDraft.answers }
            : serverMap;

        answersRef.current = merged;
        setAnswersMap(merged);
        writeLocalDraft(data.attempt.id, merged);

        if (localDraft && localUpdatedMs > attemptUpdatedMs) {
          void flushAnswersToServer(merged);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMsg(
            error instanceof ClientApiError
              ? error.message
              : 'Không thể khởi tạo phiên làm bài kiểm tra.',
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void initAttempt();
    return () => {
      cancelled = true;
    };
  }, [
    classId,
    flushAnswersToServer,
    provider.quizzes,
    quizId,
    requestedAttemptId,
    router,
  ]);

  // Auto-flush pending draft when browser comes back online
  useEffect(() => {
    const handleOnline = () => {
      if (attemptIdRef.current && !autoSubmittedRef.current) {
        void flushAnswersToServer();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [flushAnswersToServer]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  const handleSubmitAttempt = useCallback(
    async (isAutoExpire = false) => {
      const attemptId = attemptIdRef.current;
      if (!attemptId || autoSubmittedRef.current) {
        return;
      }
      autoSubmittedRef.current = true;
      setSubmitting(true);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      try {
        await provider.quizzes.submitAttempt(attemptId, {
          answers: toAnswerItems(answersRef.current),
          idempotencyKey: createIdempotencyKey(),
        });
        clearLocalDraft(attemptId);
        syncLocalCounts();
        toast.success(
          isAutoExpire
            ? 'Hết thời gian làm bài! Hệ thống đã tự động nộp bài.'
            : 'Đã nộp bài kiểm tra thành công!',
        );
        router.replace(
          `/student/classes/${classId}/quizzes/${quizId}/results?attemptId=${encodeURIComponent(attemptId)}`,
        );
      } catch (error) {
        autoSubmittedRef.current = false;
        setSubmitting(false);
        toast.error(
          error instanceof ClientApiError
            ? error.message
            : 'Không thể nộp bài lúc này. Đang giữ bản nháp trên thiết bị.',
        );
      }
    },
    [
      classId,
      provider.quizzes,
      quizId,
      router,
      syncLocalCounts,
      toast,
      toAnswerItems,
    ],
  );

  // Server-skewed countdown timer + auto-submit on 00:00
  useEffect(() => {
    if (!runtime || loading) {
      return;
    }
    const tick = () => {
      if (autoSubmittedRef.current) {
        return;
      }
      const adjustedNowMs = Date.now() + clockOffsetMsRef.current;
      const secLeft = Math.max(
        0,
        Math.floor((serverEndsAtMsRef.current - adjustedNowMs) / 1000),
      );
      setRemainingSec(secLeft);
      if (secLeft === 0) {
        void handleSubmitAttempt(true);
      }
    };

    tick();
    const intervalId = setInterval(tick, 500);
    return () => clearInterval(intervalId);
  }, [handleSubmitAttempt, loading, runtime]);

  const handleSelectOption = (questionId: string, optionId: string) => {
    const nextMap = { ...answersRef.current, [questionId]: optionId };
    answersRef.current = nextMap;
    setAnswersMap(nextMap);

    if (attemptIdRef.current) {
      writeLocalDraft(attemptIdRef.current, nextMap);
    }

    setSyncStatus('saving');
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void flushAnswersToServer(nextMap);
    }, 600);
  };

  const answeredCount = useMemo(
    () =>
      runtime
        ? runtime.questions.filter((q) => Boolean(answersMap[q.id])).length
        : 0,
    [answersMap, runtime],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-ptit-red-700" />
        <span className="ml-2 text-sm text-slate-600">
          Đang khởi tạo phòng thi và đồng bộ đồng hồ máy chủ...
        </span>
      </div>
    );
  }

  if (errorMsg || !runtime) {
    return (
      <EmptyState
        title="Không thể bắt đầu bài kiểm tra"
        description={errorMsg ?? 'Không tìm thấy phiên làm bài hợp lệ.'}
        action={
          <Link
            href={`/student/classes/${classId}/learn`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Không gian học tập</span>
          </Link>
        }
      />
    );
  }

  const questions = runtime.questions;
  const totalQuestions = questions.length;
  const activeQuestion = questions[currentIdx] ?? questions[0];
  const isTimeUrgent = remainingSec <= 60;

  return (
    <div className="space-y-5">
      {/* Top Exam Status Bar */}
      <section className="sticky top-16 z-10 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-ptit-red-700 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                Lần làm #{runtime.attempt.attemptNo}
              </span>
              {runtime.resumed ? (
                <StatusBadge
                  tone="info"
                  label="Khôi phục phiên làm bài (Resume)"
                />
              ) : null}

              {/* Autosave Status Pill */}
              {syncStatus === 'saved' ? (
                <StatusBadge tone="success" withDot label="Đã lưu" />
              ) : syncStatus === 'saving' ? (
                <StatusBadge tone="info" withDot label="Đang lưu..." />
              ) : (
                <button
                  type="button"
                  onClick={() => void flushAnswersToServer()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  <CloudOff className="h-3 w-3" />
                  <span>Chưa lưu — tự thử lại</span>
                  <RefreshCw className="h-3 w-3" />
                </button>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-bold text-slate-900 sm:text-lg">
              {runtime.quizTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Server-Synchronized Countdown */}
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-sm font-bold ${
                isTimeUrgent
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>{formatCountdownSec(remainingSec)}</span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ptit-red-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Nộp bài ({answeredCount}/{totalQuestions})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Split: Question Area + Question Navigator Grid */}
      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Questions Workspace */}
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
            <span className="font-medium text-slate-600">
              Đã chọn{' '}
              <strong className="text-slate-900">
                {answeredCount}/{totalQuestions}
              </strong>{' '}
              câu hỏi
            </span>
            <button
              type="button"
              onClick={() => setShowAllMode((prev) => !prev)}
              className="font-semibold text-ptit-red-700 hover:underline"
            >
              {showAllMode ? 'Xem từng câu' : 'Xem toàn bộ đề'}
            </button>
          </div>

          {(showAllMode ? questions : activeQuestion ? [activeQuestion] : []).map(
            (q) => {
              const qIndex = questions.findIndex((item) => item.id === q.id);
              const selectedOptId = answersMap[q.id] ?? '';

              return (
                <article
                  key={q.id}
                  id={`quiz-q-${q.id}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                      Câu {qIndex + 1} / {totalQuestions}
                    </span>
                    {selectedOptId ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Đã chọn đáp án
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Chưa trả lời</span>
                    )}
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    {q.stem}
                  </h3>

                  <div className="mt-4 space-y-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isChecked = selectedOptId === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                            isChecked
                              ? 'border-ptit-red-600 bg-ptit-red-50/70 font-medium text-ptit-red-950 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${q.id}`}
                            value={opt.id}
                            checked={isChecked}
                            onChange={() => handleSelectOption(q.id, opt.id)}
                            className="h-4 w-4 shrink-0 text-ptit-red-700"
                          />
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                              isChecked
                                ? 'border-ptit-red-700 bg-ptit-red-700 text-white'
                                : 'border-slate-300 bg-slate-50 text-slate-600'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="flex-1">{opt.text}</span>
                        </label>
                      );
                    })}
                  </div>
                </article>
              );
            },
          )}

          {!showAllMode && totalQuestions > 1 ? (
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Câu trước</span>
              </button>
              <button
                type="button"
                disabled={currentIdx >= totalQuestions - 1}
                onClick={() =>
                  setCurrentIdx((i) => Math.min(totalQuestions - 1, i + 1))
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <span>Câu tiếp theo</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Question Navigator Grid */}
        <aside className="w-full shrink-0 lg:w-72">
          <div className="sticky top-36 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách câu hỏi ({answeredCount}/{totalQuestions})
            </h3>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = Boolean(answersMap[q.id]);
                const isCurrent = !showAllMode && idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      if (showAllMode) {
                        document
                          .getElementById(`quiz-q-${q.id}`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                    className={`flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-bold transition ${
                      isCurrent
                        ? 'border-ptit-red-700 bg-ptit-red-700 text-white ring-2 ring-ptit-red-200'
                        : isAnswered
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-emerald-200" />
                <span>Đã chọn đáp án</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-slate-200" />
                <span>Chưa trả lời</span>
              </div>
              <p className="pt-1 text-[11px] text-slate-400">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                Bản nháp được lưu cục bộ &amp; tự đồng bộ khi có mạng.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Confirm Submit Modal */}
      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Xác nhận nộp bài kiểm tra?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Bạn đã hoàn thành{' '}
              <strong className="text-slate-900">
                {answeredCount}/{totalQuestions}
              </strong>{' '}
              câu hỏi. Sau khi nộp bài, bạn không thể tiếp tục chỉnh sửa lượt làm
              bài này.
            </p>
            {answeredCount < totalQuestions ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Vẫn còn {totalQuestions - answeredCount} câu hỏi chưa có đáp án.
                </span>
              </div>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Quay lại làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitAttempt(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Xác nhận nộp bài</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
