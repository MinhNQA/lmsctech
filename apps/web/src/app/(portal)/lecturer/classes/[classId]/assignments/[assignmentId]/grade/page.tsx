'use client';

import {
  AssignmentGradingBoardDto,
  ClassStatus,
  ClassSubmissionRowDto,
  SubmissionStatus,
  UserRole,
} from '@lms/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  Loader2,
  Lock,
  Megaphone,
  RefreshCw,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

interface RowDraft {
  scoreStr: string;
  isAbsent: boolean;
  comment: string;
}

interface PendingReasonAction {
  row: ClassSubmissionRowDto;
  publish: boolean;
  score: number | null;
  isAbsent: boolean;
  comment: string;
}

function getRowStatusBadge(row: ClassSubmissionRowDto): {
  label: string;
  tone: 'neutral' | 'info' | 'warning' | 'success';
} {
  switch (row.submission?.status) {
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

export default function LecturerAssignmentGradePage() {
  const params = useParams<{ classId: string; assignmentId: string }>();
  const classId = params?.classId ?? '';
  const assignmentId = params?.assignmentId ?? '';
  const toast = useToast();
  const { provider, currentUser, syncLocalCounts } = useDataProvider();

  const [board, setBoard] = useState<AssignmentGradingBoardDto | null>(null);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [bulkPublishing, setBulkPublishing] = useState(false);

  // Mandatory Reason Modal on repeated regrade
  const [pendingAction, setPendingAction] =
    useState<PendingReasonAction | null>(null);
  const [editReason, setEditReason] = useState('');

  // History modal
  const [historyRow, setHistoryRow] = useState<ClassSubmissionRowDto | null>(
    null,
  );

  const canAccess =
    currentUser?.role === UserRole.LECTURER ||
    currentUser?.role === UserRole.ADMIN;

  const fetchBoard = useCallback(async () => {
    if (!assignmentId || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await provider.assignments.listSubmissions(assignmentId);
      setBoard(data);
      const nextDrafts: Record<string, RowDraft> = {};
      for (const row of data.rows) {
        nextDrafts[row.studentId] = {
          scoreStr:
            row.submission?.score !== null && row.submission?.score !== undefined
              ? String(row.submission.score)
              : '',
          isAbsent: Boolean(row.submission?.isAbsent),
          comment: row.submission?.comment ?? '',
        };
      }
      setDrafts(nextDrafts);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải danh sách bài nộp của sinh viên.',
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentId, canAccess, provider.assignments]);

  useEffect(() => {
    void fetchBoard();
  }, [fetchBoard]);

  const updateDraft = (studentId: string, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        scoreStr: prev[studentId]?.scoreStr ?? '',
        isAbsent: prev[studentId]?.isAbsent ?? false,
        comment: prev[studentId]?.comment ?? '',
        ...patch,
      },
    }));
  };

  const executeGrade = async (
    row: ClassSubmissionRowDto,
    params: {
      score: number | null;
      isAbsent: boolean;
      comment: string;
      publish: boolean;
      reason?: string;
    },
  ) => {
    setSavingStudentId(row.studentId);
    try {
      const dto = {
        score: params.isAbsent ? null : params.score,
        isAbsent: params.isAbsent,
        comment: params.comment.trim() || undefined,
        publish: params.publish,
        ...(params.reason ? { reason: params.reason.trim() } : {}),
      };
      if (row.submission?.id) {
        await provider.assignments.gradeSubmission(row.submission.id, dto);
      } else {
        await provider.assignments.gradeByStudent(
          assignmentId,
          row.studentId,
          dto,
        );
      }
      syncLocalCounts();
      toast.success(
        params.publish
          ? `Đã chấm & công bố điểm cho ${row.fullName}.`
          : `Đã lưu nháp điểm cho ${row.fullName}.`,
      );
      await fetchBoard();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu điểm bài tập.',
      );
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleRowAction = (row: ClassSubmissionRowDto, publish: boolean) => {
    const draft = drafts[row.studentId] ?? {
      scoreStr: '',
      isAbsent: false,
      comment: '',
    };

    let parsedScore: number | null = null;
    if (!draft.isAbsent) {
      if (draft.scoreStr.trim() === '') {
        toast.error('Vui lòng nhập điểm từ 0 đến 10 hoặc đánh dấu Vắng.');
        return;
      }
      const num = Number(draft.scoreStr);
      if (!Number.isFinite(num) || num < 0 || num > 10) {
        toast.error('Điểm số không hợp lệ. Điểm phải nằm trong khoảng từ 0 đến 10.');
        return;
      }
      parsedScore = Math.round(num * 100) / 100;
    }

    const sub = row.submission;
    if (sub?.isPublished && sub.publishedEditCount >= 2) {
      setEditReason('');
      setPendingAction({
        row,
        publish,
        score: parsedScore,
        isAbsent: draft.isAbsent,
        comment: draft.comment,
      });
      return;
    }

    void executeGrade(row, {
      score: parsedScore,
      isAbsent: draft.isAbsent,
      comment: draft.comment,
      publish,
    });
  };

  const handleBulkPublish = async () => {
    if (!board) {
      return;
    }
    const targetIds = board.rows
      .map((r) => r.submission)
      .filter(
        (s): s is NonNullable<typeof s> =>
          Boolean(
            s &&
              !s.isPublished &&
              (s.isAbsent || (s.score !== null && s.score !== undefined)),
          ),
      )
      .map((s) => s.id);

    setBulkPublishing(true);
    try {
      await provider.assignments.publishGrades(
        assignmentId,
        targetIds.length > 0 ? { submissionIds: targetIds } : {},
      );
      syncLocalCounts();
      toast.success('Đã công bố toàn bộ điểm đã chấm cho sinh viên.');
      await fetchBoard();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể công bố điểm hàng loạt.',
      );
    } finally {
      setBulkPublishing(false);
    }
  };

  const handleDownloadFile = async (row: ClassSubmissionRowDto) => {
    const sub = row.submission;
    if (!sub) {
      return;
    }
    try {
      await provider.assignments.downloadSubmissionFile(
        sub.id,
        sub.fileUrl,
        sub.fileName ?? `${row.studentCode || row.studentId}-bai-nop`,
      );
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải tệp bài nộp của sinh viên.',
      );
    }
  };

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
          Chỉ Giảng viên hoặc Quản trị viên mới được chấm điểm bài tập.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        <span className="ml-2 text-sm text-slate-600">
          Đang tải bảng chấm điểm bài tập...
        </span>
      </div>
    );
  }

  if (errorMsg || !board) {
    return (
      <EmptyState
        title="Không tải được bảng chấm điểm"
        description={errorMsg ?? 'Không tìm thấy dữ liệu bài tập.'}
        action={
          <Link
            href={`/lecturer/classes/${classId}/assignments`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Quản lý Bài tập</span>
          </Link>
        }
      />
    );
  }

  const isClosed = board.classStatus === ClassStatus.CLOSED;
  const submittedCount = board.rows.filter(
    (r) => r.submission && r.submission.status !== SubmissionStatus.CHUA_NOP,
  ).length;
  const gradedCount = board.rows.filter(
    (r) =>
      r.submission &&
      (r.submission.isAbsent ||
        (r.submission.score !== null && r.submission.score !== undefined)),
  ).length;
  const publishedCount = board.rows.filter(
    (r) => r.submission?.isPublished,
  ).length;

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <Link
          href={`/lecturer/classes/${classId}/assignments`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại Quản lý Bài tập</span>
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-700 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
                {board.classCode}
              </span>
              <StatusBadge
                tone={isClosed ? 'neutral' : 'success'}
                withDot
                label={isClosed ? 'Đã đóng' : 'Đang mở'}
              />
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              Chấm điểm: {board.assignment.title}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Sinh viên: <strong>{board.rows.length}</strong> · Đã nộp:{' '}
              <strong>{submittedCount}</strong> · Đã chấm:{' '}
              <strong>{gradedCount}</strong> · Đã công bố:{' '}
              <strong className="text-brand-700">{publishedCount}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchBoard()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </button>
            {!isClosed ? (
              <button
                type="button"
                disabled={bulkPublishing}
                onClick={() => void handleBulkPublish()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
              >
                {bulkPublishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Megaphone className="h-3.5 w-3.5" />
                )}
                <span>Công bố tất cả điểm đã chấm</span>
              </button>
            ) : null}
          </div>
        </div>

        {isClosed ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Lock className="h-4 w-4 shrink-0 text-sun-700" />
            <span>
              <strong>Lớp đã đóng:</strong> Chế độ chỉ xem, không thể
              chỉnh sửa hoặc công bố điểm mới.
            </span>
          </div>
        ) : null}
      </section>

      {/* Centralized Grading Table */}
      <section className="overflow-hidden rounded-2xl border border-brand-900/[0.08] bg-white shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        {board.rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Lớp chưa có sinh viên ghi danh"
              description="Giáo vụ cần ghi danh sinh viên vào lớp học phần trước khi chấm bài."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-brand-100 text-xs">
              <thead className="bg-brand-50/50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Sinh viên</th>
                  <th className="px-4 py-3">Bài nộp</th>
                  <th className="px-4 py-3">Điểm (0–10) / Vắng</th>
                  <th className="px-4 py-3">Nhận xét</th>
                  <th className="px-4 py-3">Trạng thái công bố</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {board.rows.map((row) => {
                  const sub = row.submission;
                  const draft = drafts[row.studentId] ?? {
                    scoreStr: '',
                    isAbsent: false,
                    comment: '',
                  };
                  const statusMeta = getRowStatusBadge(row);
                  const isRowSaving = savingStudentId === row.studentId;
                  const requiresReasonNext = Boolean(
                    sub?.isPublished && sub.publishedEditCount >= 2,
                  );

                  return (
                    <tr key={row.studentId} className="align-top hover:bg-brand-50/30">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{row.fullName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {row.studentCode || row.email}
                        </p>
                        <div className="mt-1">
                          <StatusBadge
                            tone={statusMeta.tone}
                            withDot
                            label={statusMeta.label}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {sub?.fileName ? (
                          <div className="space-y-1">
                            <p className="max-w-[180px] truncate font-medium text-slate-800">
                              {sub.fileName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatBytes(sub.sizeBytes ?? 0)}
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleDownloadFile(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-white px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                            >
                              <Download className="h-3 w-3" />
                              <span>Tải bài</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Chưa nộp tệp</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step="0.25"
                            disabled={isClosed || draft.isAbsent}
                            value={draft.isAbsent ? '' : draft.scoreStr}
                            onChange={(e) =>
                              updateDraft(row.studentId, {
                                scoreStr: e.target.value,
                              })
                            }
                            placeholder="0 - 10"
                            className="w-24 rounded-lg border border-brand-200 px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-100"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                            <input
                              type="checkbox"
                              disabled={isClosed}
                              checked={draft.isAbsent}
                              onChange={(e) =>
                                updateDraft(row.studentId, {
                                  isAbsent: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-brand-300 text-brand-600"
                            />
                            <span>Vắng mặt</span>
                          </label>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <textarea
                          rows={2}
                          disabled={isClosed}
                          value={draft.comment}
                          onChange={(e) =>
                            updateDraft(row.studentId, {
                              comment: e.target.value,
                            })
                          }
                          placeholder="Nhận xét bài làm..."
                          className="w-48 rounded-lg border border-brand-200 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                        />
                      </td>

                      <td className="px-4 py-3">
                        <div className="space-y-1.5">
                          <StatusBadge
                            tone={sub?.isPublished ? 'success' : 'neutral'}
                            label={sub?.isPublished ? 'Đã công bố' : 'Chưa công bố'}
                          />
                          {sub?.isPublished ? (
                            <p className="text-[11px] text-slate-600">
                              Số lần sửa sau công bố:{' '}
                              <strong
                                className={
                                  requiresReasonNext
                                    ? 'text-sun-800'
                                    : 'text-slate-900'
                                }
                              >
                                {sub.publishedEditCount}
                              </strong>
                            </p>
                          ) : null}
                          {requiresReasonNext ? (
                            <StatusBadge
                              tone="warning"
                              label="Cần lý do khi sửa"
                            />
                          ) : null}
                          {sub && sub.gradeHistory.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setHistoryRow(row)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
                            >
                              <History className="h-3 w-3" />
                              <span>Lịch sử ({sub.gradeHistory.length})</span>
                            </button>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        {!isClosed ? (
                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              type="button"
                              disabled={isRowSaving}
                              onClick={() => handleRowAction(row, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50"
                            >
                              {isRowSaving ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              <span>Lưu nháp</span>
                            </button>
                            <button
                              type="button"
                              disabled={isRowSaving}
                              onClick={() => handleRowAction(row, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Công bố điểm</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Mandatory Reason Modal */}
      {pendingAction ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-brand-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sun-100 text-sun-800">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Yêu cầu Lý do Sửa điểm
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Điểm của sinh viên{' '}
                  <strong>{pendingAction.row.fullName}</strong> đã được công bố và
                  chỉnh sửa{' '}
                  <strong>
                    {pendingAction.row.submission?.publishedEditCount ?? 0} lần
                  </strong>
                  . Vui lòng nhập lý do sửa điểm để lưu vào nhật ký hệ thống.
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lý do chỉnh sửa điểm *
              </label>
              <textarea
                rows={3}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="VD: Phúc khảo bài làm, cộng điểm phần thiết kế ERD..."
                className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!editReason.trim()) {
                    toast.error('Vui lòng nhập lý do chỉnh sửa điểm trước khi xác nhận.');
                    return;
                  }
                  const action = pendingAction;
                  setPendingAction(null);
                  void executeGrade(action.row, {
                    score: action.score,
                    isAbsent: action.isAbsent,
                    comment: action.comment,
                    publish: action.publish,
                    reason: editReason.trim(),
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Xác nhận lưu điểm</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Grade History Modal */}
      {historyRow && historyRow.submission ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                Lịch sử sửa điểm — {historyRow.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryRow(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[60vh] space-y-2.5 overflow-y-auto p-5 text-xs">
              {historyRow.submission.gradeHistory.map((h, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span>
                      Điểm: {h.oldAbsent ? 'Vắng' : h.oldScore ?? '--'} →{' '}
                      {h.newAbsent ? 'Vắng' : h.newScore ?? '--'}
                    </span>
                    <span className="text-[11px] font-normal text-slate-500">
                      {new Date(h.editedAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  {h.reason ? (
                    <p className="mt-1 text-amber-900">
                      <strong>Lý do:</strong> {h.reason}
                    </p>
                  ) : null}
                  {h.newComment ? (
                    <p className="mt-1 text-slate-600">
                      <strong>Nhận xét:</strong> {h.newComment}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
