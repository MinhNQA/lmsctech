'use client';

import { QuizEntity, QuizStatus, UserRole } from '@lms/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

export default function LecturerQuizPreviewPage() {
  const params = useParams<{ classId: string; quizId: string }>();
  const classId = params?.classId ?? '';
  const quizId = params?.quizId ?? '';
  const { provider, currentUser } = useDataProvider();

  const [quiz, setQuiz] = useState<QuizEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchQuiz = useCallback(async () => {
    if (!quizId || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.quizzes.getById(quizId);
      setQuiz(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải dữ liệu xem trước bài kiểm tra.',
      );
    } finally {
      setLoading(false);
    }
  }, [canAccess, provider.quizzes, quizId]);

  useEffect(() => {
    void fetchQuiz();
  }, [fetchQuiz]);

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
          Chỉ Giảng viên hoặc Quản trị viên mới có quyền xem trước đáp án đề thi.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải bản xem trước đề thi...
        </span>
      </div>
    );
  }

  if (errorMsg || !quiz) {
    return (
      <EmptyState
        title="Không tải được đề thi xem trước"
        description={errorMsg ?? 'Không tìm thấy bài kiểm tra.'}
        action={
          <Link
            href={`/lecturer/classes/${classId}/quizzes`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Quản lý bài kiểm tra</span>
          </Link>
        }
      />
    );
  }

  const answerPolicyLabel =
    quiz.showAnswersPolicy === 'AFTER_SUBMIT'
      ? 'Ngay sau khi nộp bài'
      : quiz.showAnswersPolicy === 'AFTER_CLOSE'
        ? 'Sau khi đóng đề'
        : 'Không hiển thị đáp án';

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <Link
          href={`/lecturer/classes/${classId}/quizzes`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Quản lý bài kiểm tra</span>
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone="brand"
                withDot
                label="Chế độ Xem trước Giảng viên"
              />
              <StatusBadge
                tone={quiz.status === QuizStatus.PUBLISHED ? 'success' : 'neutral'}
                label={
                  quiz.status === QuizStatus.PUBLISHED
                    ? 'Đã xuất bản'
                    : 'Bản nháp'
                }
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {quiz.title}
            </h2>
            {quiz.description ? (
              <p className="mt-1 text-xs text-slate-600">{quiz.description}</p>
            ) : null}
          </div>

          <div className="rounded-xl border border-brand-100 bg-brand-50/40 px-4 py-3 text-xs text-slate-700">
            <p className="flex items-center gap-1.5 font-semibold">
              <Clock className="h-3.5 w-3.5 text-brand-600" />
              <span>Thời lượng: {quiz.durationMin} phút</span>
            </p>
            <p className="mt-1">
              Số câu hỏi: <strong>{quiz.questions.length}</strong> · Lượt làm:{' '}
              <strong>
                {quiz.maxAttempts === null
                  ? 'Không giới hạn'
                  : quiz.maxAttempts}
              </strong>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Hiển thị đáp án: <strong>{answerPolicyLabel}</strong>
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-200 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
          <Eye className="h-4 w-4 shrink-0 text-sun-700" />
          <span>
            Đây là giao diện mô phỏng bài thi theo góc nhìn sinh viên, kèm đánh dấu
            đáp án đúng và giải thích để giảng viên rà soát trước khi mở đề.
          </span>
        </div>
      </section>

      {/* Questions Preview */}
      <div className="space-y-4">
        {quiz.questions.map((q, idx) => (
          <article
            key={q.id}
            className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                  Câu {idx + 1} / {quiz.questions.length}
                </span>
                {q.difficulty ? (
                  <StatusBadge tone="neutral" label={q.difficulty} />
                ) : null}
                {q.topicTag ? (
                  <StatusBadge tone="sun" label={q.topicTag} />
                ) : null}
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                v{q.version}
              </span>
            </div>

            <h3 className="mt-3 text-sm font-bold text-slate-900 sm:text-base">
              {q.stem}
            </h3>

            <ul className="mt-3 space-y-2">
              {q.options.map((opt, optIdx) => {
                const isCorrect = Boolean(opt.isCorrect);
                return (
                  <li
                    key={opt.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                      isCorrect
                        ? 'border-brand-300 bg-brand-50 font-semibold text-brand-950'
                        : 'border-slate-200 bg-slate-50/50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                          isCorrect
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-slate-300 bg-white text-slate-600'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span>{opt.text}</span>
                    </div>
                    {isCorrect ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        <CheckCircle2 className="h-3 w-3" />
                        Đáp án đúng
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            {q.explanation ? (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-sun-200 bg-sun-50/80 p-3 text-xs text-sun-800">
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-sun-700" />
                <div>
                  <span className="font-bold">Giải thích: </span>
                  <span>{q.explanation}</span>
                </div>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
