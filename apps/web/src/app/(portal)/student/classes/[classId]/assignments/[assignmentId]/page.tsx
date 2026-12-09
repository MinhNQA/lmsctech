'use client';

import {
  ALLOWED_SUBMISSION_EXTENSIONS,
  AssignmentListItemDto,
  ClassStatus,
  MAX_SUBMISSION_BYTES,
  SubmissionStatus,
} from '@lms/shared';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  Lock,
  Send,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import {
  formatBytes,
  formatCountdownSec,
  isAllowedSubmissionExtension,
} from '@/lib/format';

function getSubmissionStatusMeta(status?: SubmissionStatus | null): {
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

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function StudentAssignmentDetailPage() {
  const params = useParams<{ classId: string; assignmentId: string }>();
  const classId = params?.classId ?? '';
  const assignmentId = params?.assignmentId ?? '';
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [assignment, setAssignment] = useState<AssignmentListItemDto | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number>(0);

  const loadAssignment = useCallback(async () => {
    if (!assignmentId) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.assignments.getById(assignmentId);
      setAssignment(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải thông tin bài tập.',
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentId, provider.assignments]);

  useEffect(() => {
    void loadAssignment();
  }, [loadAssignment]);

  useEffect(() => {
    if (!assignment) {
      return;
    }
    const deadlineMs = new Date(assignment.deadline).getTime();
    const updateCountdown = () => {
      const sec = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setCountdownSec(sec);
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [assignment]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!isAllowedSubmissionExtension(file.name)) {
      setFileError(
        `Định dạng tệp không hợp lệ. Chỉ chấp nhận: ${ALLOWED_SUBMISSION_EXTENSIONS.join(', ')}.`,
      );
      setSelectedFile(null);
      event.target.value = '';
      return;
    }
    if (file.size > MAX_SUBMISSION_BYTES) {
      setFileError(
        `Dung lượng tệp (${formatBytes(file.size)}) vượt quá giới hạn tối đa 50 MB.`,
      );
      setSelectedFile(null);
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleConfirmSubmit = async () => {
    if (!assignment || !selectedFile) {
      return;
    }
    setSubmitting(true);
    try {
      await provider.assignments.submit(
        assignment.id,
        selectedFile,
        createIdempotencyKey(),
      );
      syncLocalCounts();
      setConfirmOpen(false);
      setSelectedFile(null);
      toast.success('Đã nộp bài tập thành công!');
      await loadAssignment();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể nộp bài tập. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-ptit-red-700" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải chi tiết bài tập...
        </span>
      </div>
    );
  }

  if (errorMsg || !assignment) {
    return (
      <EmptyState
        title="Không tải được bài tập"
        description={errorMsg ?? 'Không tìm thấy bài tập yêu cầu.'}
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

  const sub = assignment.mySubmission;
  const hasSubmitted = Boolean(
    sub && (sub.submittedAt || sub.status !== SubmissionStatus.CHUA_NOP),
  );
  const statusMeta = getSubmissionStatusMeta(sub?.status);
  const nowMs = Date.now();
  const notYetOpen = nowMs < new Date(assignment.openAt).getTime();
  const isPastDeadline =
    assignment.isPastDeadline || nowMs > new Date(assignment.deadline).getTime();
  const isClosed = assignment.classStatus === ClassStatus.CLOSED;
  const canUpload = !hasSubmitted && !isPastDeadline && !isClosed && !notYetOpen;

  return (
    <div className="space-y-5">
      {/* Header & Details */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <Link
          href={`/student/classes/${classId}/learn`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-ptit-red-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Không gian học tập (SCR-07)</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                {assignment.classCode}
              </span>
              <StatusBadge
                tone={statusMeta.tone}
                withDot
                label={statusMeta.label}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {assignment.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Lớp: <strong>{assignment.className}</strong>
            </p>
          </div>

          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              isPastDeadline
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <p className="flex items-center gap-1.5 font-semibold">
              <Clock className="h-4 w-4" />
              <span>
                {isPastDeadline
                  ? 'Đã quá hạn nộp bài (BR-20)'
                  : `Còn lại: ${formatCountdownSec(countdownSec)}`}
              </span>
            </p>
            <p className="mt-1 text-[11px]">
              Hạn chót: {new Date(assignment.deadline).toLocaleString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
          {assignment.description}
        </div>
      </section>

      {/* Submission Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <FileCheck2 className="h-5 w-5 text-ptit-red-700" />
          <span>Nộp bài tập (Tối đa 50 MB · Chỉ nộp 1 lần — BR-19)</span>
        </h3>

        {hasSubmitted && sub ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <p className="text-sm font-bold">
                  Bạn đã hoàn tất nộp bài tập này
                </p>
                {sub.fileName ? (
                  <p>
                    Tệp đã nộp: <strong>{sub.fileName}</strong> (
                    {formatBytes(sub.sizeBytes ?? 0)})
                  </p>
                ) : null}
                {sub.submittedAt ? (
                  <p>
                    Thời điểm nộp:{' '}
                    <strong>
                      {new Date(sub.submittedAt).toLocaleString('vi-VN')}
                    </strong>
                  </p>
                ) : null}
                <p className="text-[11px] text-emerald-800">
                  Theo quy định BR-19, mỗi bài tập chỉ được nộp duy nhất 1 lần và
                  không thể ghi đè.
                </p>
              </div>
            </div>
          </div>
        ) : isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <Lock className="h-5 w-5 shrink-0 text-amber-700" />
            <span>
              <strong>Lớp học phần đã đóng (BR-25):</strong> Không thể nộp bài tập.
            </span>
          </div>
        ) : isPastDeadline ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
            <Lock className="h-5 w-5 shrink-0 text-red-700" />
            <span>
              <strong>Đã quá hạn nộp bài (BR-20):</strong> Hệ thống đã khóa cứng
              chức năng nộp bài sau thời điểm{' '}
              {new Date(assignment.deadline).toLocaleString('vi-VN')}.
            </span>
          </div>
        ) : notYetOpen ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">
            <Clock className="h-5 w-5 shrink-0 text-sky-700" />
            <span>
              Chưa đến thời gian mở nộp bài (Mở lúc{' '}
              {new Date(assignment.openAt).toLocaleString('vi-VN')}).
            </span>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {fileError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{fileError}</span>
              </div>
            ) : null}

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-ptit-red-400 hover:bg-ptit-red-50/30">
              <Upload className="h-7 w-7 text-ptit-red-700" />
              <span className="mt-2 text-sm font-semibold text-slate-800">
                {selectedFile
                  ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                  : 'Nhấn để chọn tệp bài làm (.doc, .docx, .xls, .xlsx, .zip, .pdf)'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Dung lượng tối đa 50 MB · Chú ý kiểm tra kỹ tệp trước khi nộp
              </span>
              <input
                type="file"
                accept=".doc,.docx,.xls,.xlsx,.zip,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canUpload || !selectedFile}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ptit-red-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Nộp bài tập</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Published Grade & Comment (BR-22) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Award className="h-5 w-5 text-ptit-red-700" />
          <span>Kết quả chấm điểm (BR-22)</span>
        </h3>

        {sub?.isPublished ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-800">
                  Điểm đã công bố chính thức
                </p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-emerald-950">
                  {sub.isAbsent ? 'Vắng (0)' : `${sub.score ?? 0} / 10`}
                </p>
              </div>
              <StatusBadge tone="success" withDot label="Đã công bố điểm" />
            </div>

            {sub.comment ? (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3 text-xs text-slate-800">
                <p className="font-bold text-slate-900">Nhận xét của Giảng viên:</p>
                <p className="mt-1 whitespace-pre-line">{sub.comment}</p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            {hasSubmitted
              ? 'Bài nộp của bạn đang chờ giảng viên chấm và công bố điểm (BR-22).'
              : 'Chưa có điểm công bố cho bài tập này.'}
          </p>
        )}
      </section>

      {/* Irreversible Warning Modal (BR-19) */}
      {confirmOpen && selectedFile ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Xác nhận nộp bài tập (Không thể hoàn tác — BR-19)
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Bạn chuẩn bị nộp tệp{' '}
                  <strong className="text-slate-900">{selectedFile.name}</strong>{' '}
                  ({formatBytes(selectedFile.size)}). Mỗi bài tập chỉ được nộp{' '}
                  <strong className="text-ptit-red-700">
                    duy nhất 1 lần
                  </strong>{' '}
                  và không thể thay thế tệp sau khi xác nhận!
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Kiểm tra lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSubmit()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Xác nhận nộp ngay</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
