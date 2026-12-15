'use client';

import {
  AttemptStatus,
  QuizAttemptResultDetailDto,
  StudentQuizResultsSummaryDto,
} from '@lms/shared';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  Loader2,
  Lock,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

function formatSubmitReason(
  reason?: 'MANUAL' | 'TIME_EXPIRED' | 'QUIZ_CLOSED' | null,
): string {
  switch (reason) {
    case 'TIME_EXPIRED':
      return 'Hết giờ tự động nộp';
    case 'QUIZ_CLOSED':
      return 'Đề đóng tự động nộp';
    case 'MANUAL':
      return 'Sinh viên tự nộp';
    default:
      return 'Đã ghi nhận';
  }
}

export default function StudentQuizResultsPage() {
  const params = useParams<{ classId: string; quizId: string }>();
  const classId = params?.classId ?? '';
  const quizId = params?.quizId ?? '';
  const toast = useToast();

  const { provider } = useDataProvider();

  const [summary, setSummary] = useState<StudentQuizResultsSummaryDto | null>(
    null,
  );
  const [selectedAttemptId, setSelectedAttemptId] = useState<string>('');
  const [detail, setDetail] = useState<QuizAttemptResultDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!quizId) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await provider.quizzes.getResults(quizId);
      setSummary(res);

      const initialAttemptId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('attemptId') ?? ''
          : '';

      const submitted = res.attempts.filter(
        (a) => a.status === AttemptStatus.DA_NOP,
      );
      const preferred =
        (initialAttemptId &&
          res.attempts.find((a) => a.id === initialAttemptId)?.id) ||
        submitted[submitted.length - 1]?.id ||
        res.attempts[0]?.id ||
        '';
      setSelectedAttemptId(preferred);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải kết quả bài kiểm tra.',
      );
    } finally {
      setLoading(false);
    }
  }, [provider.quizzes, quizId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!selectedAttemptId || !summary) {
      setDetail(null);
      return;
    }
    const target = summary.attempts.find((a) => a.id === selectedAttemptId);
    if (!target || target.status !== AttemptStatus.DA_NOP) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    provider.quizzes
      .getAttemptResult(selectedAttemptId)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [provider.quizzes, selectedAttemptId, summary]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải kết quả bài kiểm tra...
        </span>
      </div>
    );
  }

  if (errorMsg || !summary) {
    return (
      <EmptyState
        title="Không tải được kết quả bài kiểm tra"
        description={errorMsg ?? 'Không tìm thấy dữ liệu bài kiểm tra.'}
        action={
          <Link
            href={`/student/classes/${classId}/learn`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Không gian học tập</span>
          </Link>
        }
      />
    );
  }

  const activeAttempt = summary.attempts.find(
    (a) => a.status === AttemptStatus.DANG_LAM,
  );
  const isLocked = Boolean(summary.isLockedForCurrentStudent);
  const canRetry =
    !isLocked &&
    (Boolean(activeAttempt) ||
      summary.allowedAttempts === null ||
      summary.attemptsUsed < summary.allowedAttempts);

  const summaryPercent =
    summary.scorePercent !== null && summary.scorePercent !== undefined
      ? Math.round(summary.scorePercent)
      : summary.bestScore !== null
        ? Math.round((summary.bestScore / 10) * 100)
        : null;

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <Link
          href={`/student/classes/${classId}/learn`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Không gian học tập</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                Kết quả bài kiểm tra
              </span>
              {summary.attemptsUsed > 0 ? (
                <StatusBadge
                  tone={summary.passed ? 'success' : 'warning'}
                  withDot
                  label={
                    summary.passed
                      ? 'Đã hoàn thành (> 50%)'
                      : 'Chưa đạt (≤ 50%)'
                  }
                />
              ) : (
                <StatusBadge tone="neutral" label="Chưa làm bài" />
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              {summary.quizTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Số lượt đã làm: <strong>{summary.attemptsUsed}</strong> /{' '}
              <strong>
                {summary.allowedAttempts === null
                  ? 'Không giới hạn'
                  : summary.allowedAttempts}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-2.5">
              <Award className="h-5 w-5 text-brand-700" />
              <div>
                <p className="text-[11px] font-medium text-brand-800">
                  Điểm cao nhất
                </p>
                <p className="font-mono text-lg font-bold text-brand-900">
                  {summary.bestScore !== null
                    ? `${summary.bestScore}/10${
                        summaryPercent !== null ? ` (${summaryPercent}%)` : ''
                      }`
                    : 'Chưa có'}
                </p>
              </div>
            </div>

            {isLocked ? (
              <button
                type="button"
                onClick={() =>
                  toast.error(
                    summary.lockReason ||
                      'Bài kiểm tra này hiện đang bị giảng viên khóa.',
                    'Bài kiểm tra đang bị khóa',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <Lock className="h-4 w-4" />
                <span>Đang bị khóa</span>
              </button>
            ) : canRetry ? (
              <Link
                href={`/student/classes/${classId}/quizzes/${quizId}/attempt${
                  activeAttempt
                    ? `?attemptId=${encodeURIComponent(activeAttempt.id)}`
                    : ''
                }`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                <PlayCircle className="h-4 w-4" />
                <span>
                  {activeAttempt ? 'Tiếp tục lượt đang làm' : 'Làm lại'}
                </span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Quiz completion-only informational banner */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-sun-200 bg-gradient-to-r from-brand-50/70 to-sun-50 px-3.5 py-2.5 text-xs text-brand-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
          <span>
            Lưu ý: Điểm bài kiểm tra trắc nghiệm chỉ dùng để xác nhận hoàn thành bài kiểm tra (đạt khi trên 50%) và{' '}
            <strong>không dùng để tính điểm học phần</strong>.
          </span>
        </div>

        {/* Lock alert if locked by lecturer */}
        {isLocked ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <div>
              <p className="font-bold">Bài kiểm tra hiện đang bị khóa</p>
              <p className="mt-0.5">
                {summary.lockReason ||
                  'Giảng viên đã tạm khóa bài kiểm tra này đối với lớp hoặc tài khoản của bạn.'}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* Attempts List */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <h3 className="text-sm font-bold text-slate-900">
          Lịch sử các lượt làm bài ({summary.attempts.length})
        </h3>

        {summary.attempts.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Bạn chưa có lượt làm bài nào cho bài kiểm tra này.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.attempts.map((att) => {
              const isSelected = att.id === selectedAttemptId;
              const isSubmitted = att.status === AttemptStatus.DA_NOP;
              const isBest =
                isSubmitted &&
                summary.bestScore !== null &&
                att.score === summary.bestScore;
              const attPercent =
                att.score !== null && att.score !== undefined
                  ? Math.round((att.score / 10) * 100)
                  : null;
              const attPassed = attPercent !== null && attPercent > 50;

              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => setSelectedAttemptId(att.id)}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-brand-600 bg-brand-50/50 ring-1 ring-brand-200'
                      : 'border-slate-200 bg-slate-50/50 hover:border-brand-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      Lượt #{att.attemptNo}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {isBest ? (
                        <StatusBadge tone="brand" label="Cao nhất" />
                      ) : null}
                      {isSubmitted ? (
                        <StatusBadge
                          tone={attPassed ? 'success' : 'warning'}
                          label={attPassed ? 'Đạt (> 50%)' : 'Chưa đạt'}
                        />
                      ) : (
                        <StatusBadge tone="warning" label="Đang làm" />
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-mono text-lg font-bold text-brand-700">
                      {att.score !== null && att.score !== undefined
                        ? `${att.score}/10 (${attPercent}%)`
                        : '--'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatSubmitReason(att.submitReason)}
                    </span>
                  </div>

                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>
                      {att.submittedAt
                        ? `Nộp: ${new Date(att.submittedAt).toLocaleString('vi-VN')}`
                        : `Bắt đầu: ${new Date(att.startedAt).toLocaleString('vi-VN')}`}
                    </span>
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Attempt Detail & Per-question Breakdown */}
      {detailLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-10">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span className="ml-2 text-xs text-slate-600">
            Đang tải chi tiết bài làm...
          </span>
        </div>
      ) : detail ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-900/[0.08] bg-white p-4 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Chi tiết Lượt #{detail.attempt.attemptNo}
                </h3>
                <StatusBadge
                  tone={detail.passed ? 'success' : 'warning'}
                  withDot
                  label={
                    detail.passed
                      ? 'Đã hoàn thành (> 50%)'
                      : 'Chưa đạt (≤ 50%)'
                  }
                />
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Số câu đúng:{' '}
                <strong>
                  {detail.correctCount} / {detail.totalQuestions}
                </strong>{' '}
                · Điểm lượt này:{' '}
                <strong>
                  {detail.score}/10 ({Math.round(detail.scorePercent)}%)
                </strong>
              </p>
            </div>
            <StatusBadge
              tone={detail.canViewAnswers ? 'success' : 'neutral'}
              label={
                detail.canViewAnswers
                  ? 'Được phép xem đáp án chi tiết'
                  : 'Ẩn đáp án chi tiết theo cấu hình đề'
              }
            />
          </div>

          {!detail.canViewAnswers || !detail.questionBreakdown ? (
            <div className="flex items-center gap-3 rounded-2xl border border-sun-300 bg-sun-50 p-4 text-xs text-sun-800">
              <Lock className="h-5 w-5 shrink-0 text-sun-700" />
              <span>
                Đáp án chi tiết và giải thích hiện chưa được mở cho lượt làm này
                theo cấu hình của giảng viên.
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              {detail.questionBreakdown.map((item, idx) => (
                <article
                  key={item.questionId}
                  className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                      Câu {idx + 1}
                    </span>
                    {item.isCorrect ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Chính xác
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                        <XCircle className="h-3.5 w-3.5" />
                        Chưa đúng
                      </span>
                    )}
                  </div>

                  <h4 className="mt-2.5 text-sm font-bold text-slate-900">
                    {item.stem}
                  </h4>

                  <ul className="mt-3 space-y-1.5">
                    {item.options.map((opt, optIdx) => {
                      const isCorrectOpt = opt.id === item.correctOptionId;
                      const isSelectedOpt = opt.id === item.selectedOptionId;
                      let rowStyle =
                        'border-slate-200 bg-slate-50/50 text-slate-700';
                      if (isCorrectOpt) {
                        rowStyle =
                          'border-brand-300 bg-brand-50 font-semibold text-brand-950';
                      } else if (isSelectedOpt && !item.isCorrect) {
                        rowStyle =
                          'border-rose-300 bg-rose-50 font-medium text-rose-900';
                      }

                      return (
                        <li
                          key={opt.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${rowStyle}`}
                        >
                          <span>
                            <strong className="mr-1.5 font-mono">
                              {String.fromCharCode(65 + optIdx)}.
                            </strong>
                            {opt.text}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isSelectedOpt ? (
                              <StatusBadge tone="sun" label="Bạn chọn" />
                            ) : null}
                            {isCorrectOpt ? (
                              <StatusBadge tone="success" label="Đáp án đúng" />
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {item.explanation ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-sun-200 bg-sun-50 p-3 text-xs text-sun-800">
                      <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-sun-700" />
                      <div>
                        <span className="font-bold">Giải thích: </span>
                        <span>{item.explanation}</span>
                      </div>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
