'use client';

import {
  ChapterEntity,
  ClassEnrollmentItemDto,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  QuizEntity,
  QuizListItemDto,
  QuizOptionInputDto,
  QuizQuestionInputDto,
} from '@lms/shared';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Info,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import { toLocalDateTimeInput } from '@/lib/format';

/* -------------------------------------------------------------------------- */
/* CSV Parser Helper for Quiz Question Import                                 */
/* -------------------------------------------------------------------------- */

const SAMPLE_QUIZ_CSV = `stem,optionA,optionB,optionC,optionD,correct,explanation,difficulty,topicTag
"Ngôn ngữ TypeScript biên dịch sang ngôn ngữ nào?","JavaScript","Python","Java","C++",A,"TypeScript là superset của JavaScript và biên dịch sang JS.",EASY,typescript
"Hook nào dùng để quản lý side-effect trong React?","useState","useEffect","useMemo","useRef",B,"useEffect xử lý side-effect sau khi render.",MEDIUM,react`;

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCorrectOptionIndex(raw: string, optionCount: number): number {
  const val = raw.trim().toUpperCase();
  const letterMap: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 };
  if (val in letterMap && letterMap[val] < optionCount) {
    return letterMap[val];
  }
  const num = Number(val);
  if (Number.isInteger(num) && num >= 1 && num <= optionCount) {
    return num - 1;
  }
  return 0;
}

function parseCsvTextToRows(csvText: string): QuizQuestionInputDto[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return [];
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells[0]?.includes('stem') ||
    firstCells[0]?.includes('câu hỏi') ||
    firstCells[1]?.includes('option');
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const rows: QuizQuestionInputDto[] = [];
  for (const line of dataLines) {
    const cells = splitCsvLine(line);
    const stem = cells[0] ?? '';
    const rawOptions = [cells[1], cells[2], cells[3], cells[4]].filter(
      (opt): opt is string => typeof opt === 'string' && opt.trim().length > 0,
    );
    const correctIdx = parseCorrectOptionIndex(
      cells[5] ?? 'A',
      Math.max(2, rawOptions.length),
    );
    const options: QuizOptionInputDto[] = rawOptions.map((text, idx) => ({
      text,
      isCorrect: idx === correctIdx,
    }));

    const diffRaw = (cells[7] ?? '').trim().toUpperCase();
    const difficulty =
      diffRaw === 'EASY' || diffRaw === 'MEDIUM' || diffRaw === 'HARD'
        ? diffRaw
        : undefined;

    rows.push({
      stem,
      options,
      explanation: cells[6]?.trim() || undefined,
      difficulty,
      topicTag: cells[8]?.trim() || undefined,
    });
  }
  return rows;
}

function createEmptyQuestion(): QuizQuestionInputDto {
  return {
    stem: '',
    options: [
      { text: '', isCorrect: true },
      { text: '', isCorrect: false },
      { text: '', isCorrect: false },
      { text: '', isCorrect: false },
    ],
    explanation: '',
    difficulty: 'MEDIUM',
    topicTag: '',
  };
}

/* -------------------------------------------------------------------------- */
/* 1. Create / Edit Quiz Modal + CSV Import + Key-Edit Mode                   */
/* -------------------------------------------------------------------------- */

interface QuizFormModalProps {
  open: boolean;
  classId: string;
  chapters: ChapterEntity[];
  editingQuiz: QuizEntity | null;
  attemptCountTotal: number;
  onClose: () => void;
  onSuccess: (saved: QuizEntity) => void;
}

export function QuizFormModal({
  open,
  classId,
  chapters,
  editingQuiz,
  attemptCountTotal,
  onClose,
  onSuccess,
}: QuizFormModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const isKeyEditMode = Boolean(editingQuiz && attemptCountTotal > 0);

  const [chapterId, setChapterId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMin, setDurationMin] = useState('15');
  const [openAt, setOpenAt] = useState('');
  const [closeAt, setCloseAt] = useState('');
  const [unlimitedAttempts, setUnlimitedAttempts] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState('2');
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [showAnswersPolicy, setShowAnswersPolicy] = useState<
    'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER'
  >('AFTER_SUBMIT');
  const [questions, setQuestions] = useState<QuizQuestionInputDto[]>([
    createEmptyQuestion(),
  ]);
  const [reason, setReason] = useState('');

  // CSV import sub-panel
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvErrors, setCsvErrors] = useState<
    { rowNumber: number; message: string }[]
  >([]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    setCsvErrors([]);
    setShowCsvPanel(false);
    setCsvText('');
    setReason('');

    if (editingQuiz) {
      setChapterId(editingQuiz.chapterId);
      setTitle(editingQuiz.title);
      setDescription(editingQuiz.description ?? '');
      setDurationMin(String(editingQuiz.durationMin));
      setOpenAt(toLocalDateTimeInput(editingQuiz.openAt));
      setCloseAt(toLocalDateTimeInput(editingQuiz.closeAt));
      setUnlimitedAttempts(editingQuiz.maxAttempts === null);
      setMaxAttempts(
        editingQuiz.maxAttempts !== null ? String(editingQuiz.maxAttempts) : '2',
      );
      setShuffleQuestions(editingQuiz.shuffleQuestions);
      setShuffleOptions(editingQuiz.shuffleOptions);
      setShowAnswersPolicy(editingQuiz.showAnswersPolicy);
      setQuestions(
        editingQuiz.questions.map((q) => ({
          id: q.id,
          stem: q.stem,
          options: q.options.map((o) => ({
            id: o.id,
            text: o.text,
            isCorrect: Boolean(o.isCorrect),
          })),
          explanation: q.explanation ?? '',
          difficulty: q.difficulty ?? 'MEDIUM',
          topicTag: q.topicTag ?? '',
          subjectCode: q.subjectCode,
        })),
      );
    } else {
      const now = new Date();
      const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      setChapterId(chapters[0]?.id ?? '');
      setTitle('');
      setDescription('');
      setDurationMin('15');
      setOpenAt(toLocalDateTimeInput(now.toISOString()));
      setCloseAt(toLocalDateTimeInput(sevenDays.toISOString()));
      setUnlimitedAttempts(false);
      setMaxAttempts('2');
      setShuffleQuestions(true);
      setShuffleOptions(true);
      setShowAnswersPolicy('AFTER_SUBMIT');
      setQuestions([createEmptyQuestion()]);
    }
  }, [chapters, editingQuiz, open]);

  if (!open) {
    return null;
  }

  const updateQuestion = (
    idx: number,
    updater: (prev: QuizQuestionInputDto) => QuizQuestionInputDto,
  ) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? updater(q) : q)));
  };

  const handleCorrectOptionChange = (qIdx: number, optIdx: number) => {
    updateQuestion(qIdx, (q) => ({
      ...q,
      options: q.options.map((opt, idx) => ({
        ...opt,
        isCorrect: idx === optIdx,
      })),
    }));
  };

  const handleCsvFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    setCsvText(text);
    event.target.value = '';
  };

  const handleImportCsv = async () => {
    setCsvErrors([]);
    const parsedRows = parseCsvTextToRows(csvText);
    if (parsedRows.length === 0) {
      toast.warning('Vui lòng dán nội dung CSV hoặc chọn tệp CSV trước.');
      return;
    }
    setImportingCsv(true);
    try {
      const result = await provider.quizzes.importQuestions({
        rows: parsedRows,
      });
      setCsvErrors(result.errors ?? []);
      if (result.questions.length > 0) {
        setQuestions((prev) => {
          const hasOnlyEmptyPlaceholder =
            prev.length === 1 &&
            !prev[0].stem.trim() &&
            prev[0].options.every((o) => !o.text.trim());
          return hasOnlyEmptyPlaceholder
            ? result.questions
            : [...prev, ...result.questions];
        });
        toast.success(
          `Đã nhập ${result.validCount} câu hỏi hợp lệ từ CSV${
            result.errorCount > 0 ? ` (${result.errorCount} dòng lỗi)` : ''
          }.`,
        );
      } else {
        toast.error('Không có câu hỏi hợp lệ nào trong dữ liệu CSV.');
      }
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể kiểm tra và nhập câu hỏi CSV.',
      );
    } finally {
      setImportingCsv(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!chapterId) {
      setErrorMsg('Vui lòng chọn chương gắn với bài kiểm tra.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề bài kiểm tra.');
      return;
    }
    const parsedDuration = Number(durationMin);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 240) {
      setErrorMsg('Thời lượng làm bài phải từ 1 đến 240 phút.');
      return;
    }
    const openDate = new Date(openAt);
    const closeDate = new Date(closeAt);
    if (Number.isNaN(openDate.getTime()) || Number.isNaN(closeDate.getTime())) {
      setErrorMsg('Vui lòng nhập đầy đủ thời gian mở và đóng đề.');
      return;
    }
    if (closeDate.getTime() <= openDate.getTime()) {
      const msg = 'Thời gian đóng đề phải sau thời gian mở đề.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const parsedMaxAttempts = unlimitedAttempts ? null : Number(maxAttempts);
    if (
      parsedMaxAttempts !== null &&
      (!Number.isInteger(parsedMaxAttempts) || parsedMaxAttempts < 1)
    ) {
      setErrorMsg('Số lượt làm tối đa phải là số nguyên >= 1.');
      return;
    }

    if (
      isKeyEditMode &&
      editingQuiz &&
      editingQuiz.maxAttempts !== null &&
      parsedMaxAttempts !== null &&
      parsedMaxAttempts < editingQuiz.maxAttempts
    ) {
      const msg = `Không thể giảm số lượt làm bài tối đa xuống thấp hơn ${editingQuiz.maxAttempts} khi đã có sinh viên làm bài.`;
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (questions.length === 0) {
      setErrorMsg('Bài kiểm tra cần có ít nhất 1 câu hỏi.');
      return;
    }

    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.stem.trim()) {
        setErrorMsg(`Câu hỏi #${i + 1} chưa có nội dung.`);
        return;
      }
      const validOptions = q.options.filter((o) => o.text.trim().length > 0);
      if (validOptions.length < 2) {
        setErrorMsg(`Câu hỏi #${i + 1} phải có ít nhất 2 phương án trả lời.`);
        return;
      }
      const correctCount = validOptions.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        setErrorMsg(
          `Câu hỏi #${i + 1} phải chọn chính xác 1 đáp án đúng duy nhất.`,
        );
        return;
      }
    }

    if (isKeyEditMode && !reason.trim()) {
      const msg = 'Bài kiểm tra đã có lượt làm bài. Vui lòng nhập lý do cập nhật đáp án hoặc cấu hình.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const normalizedQuestions: QuizQuestionInputDto[] = questions.map((q) => ({
      ...(q.id ? { id: q.id } : {}),
      stem: q.stem.trim(),
      options: q.options
        .filter((o) => o.text.trim().length > 0)
        .map((o) => ({
          ...(o.id ? { id: o.id } : {}),
          text: o.text.trim(),
          isCorrect: Boolean(o.isCorrect),
        })),
      explanation: q.explanation?.trim() || undefined,
      difficulty: q.difficulty,
      topicTag: q.topicTag?.trim() || undefined,
      subjectCode: q.subjectCode,
    }));

    setSaving(true);
    try {
      let saved: QuizEntity;
      if (editingQuiz) {
        saved = await provider.quizzes.update(editingQuiz.id, {
          ...(isKeyEditMode
            ? {
                closeAt: closeDate.toISOString(),
                maxAttempts: parsedMaxAttempts,
                showAnswersPolicy,
                questions: normalizedQuestions,
                reason: reason.trim(),
              }
            : {
                chapterId,
                title: title.trim(),
                description: description.trim() || undefined,
                durationMin: Math.round(parsedDuration),
                openAt: openDate.toISOString(),
                closeAt: closeDate.toISOString(),
                maxAttempts: parsedMaxAttempts,
                shuffleQuestions,
                shuffleOptions,
                showAnswersPolicy,
                questions: normalizedQuestions,
              }),
        });
        toast.success(
          isKeyEditMode
            ? `Đã cập nhật đáp án bài kiểm tra "${saved.title}" và chấm lại điểm.`
            : `Đã cập nhật bài kiểm tra "${saved.title}".`,
        );
      } else {
        saved = await provider.quizzes.create({
          classId,
          chapterId,
          title: title.trim(),
          description: description.trim() || undefined,
          durationMin: Math.round(parsedDuration),
          openAt: openDate.toISOString(),
          closeAt: closeDate.toISOString(),
          maxAttempts: parsedMaxAttempts,
          shuffleQuestions,
          shuffleOptions,
          showAnswersPolicy,
          questions: normalizedQuestions,
        });
        toast.success(`Đã tạo bài kiểm tra "${saved.title}".`);
      }
      syncLocalCounts();
      onSuccess(saved);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu bài kiểm tra.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isKeyEditMode
                ? 'Cập nhật Đáp án Bài kiểm tra'
                : editingQuiz
                  ? 'Chỉnh sửa Bài kiểm tra'
                  : 'Tạo Bài kiểm tra mới'}
            </h3>
            <p className="text-xs text-slate-500">
              {isKeyEditMode
                ? `Đã có ${attemptCountTotal} lượt làm bài — Khóa cấu trúc đề, chỉ cho phép sửa đáp án đúng kèm lý do.`
                : 'Cấu hình thời gian, lượt làm bài, chính sách xem đáp án và soạn/nhập CSV câu hỏi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-5 overflow-y-auto p-5"
        >
          {isKeyEditMode ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-sun-300 bg-sun-50 p-3.5 text-xs text-sun-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sun-700" />
              <div>
                <p className="font-bold">
                  Chế độ sửa đáp án sau khi đã có sinh viên làm bài
                </p>
                <p className="mt-0.5">
                  Không thể thêm/xóa câu hỏi hoặc thay đổi nội dung câu hỏi/lựa chọn.
                  Bạn có thể thay đổi đáp án đúng, chỉnh giải thích, gia hạn thời gian đóng đề
                  hoặc tăng số lượt làm bài kèm lý do chỉnh sửa.
                </p>
              </div>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {/* Quiz Config Grid */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chương học phần *
              </label>
              <select
                value={chapterId}
                disabled={isKeyEditMode}
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.order}. {ch.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tiêu đề bài kiểm tra *
              </label>
              <input
                type="text"
                value={title}
                disabled={isKeyEditMode}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Bài kiểm tra Chương 1 — Kiến thức nền tảng"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mô tả / Hướng dẫn làm bài
              </label>
              <textarea
                rows={2}
                value={description}
                disabled={isKeyEditMode}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Nhập lưu ý cho sinh viên trước khi bắt đầu..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Thời lượng (phút) *
              </label>
              <input
                type="number"
                min={1}
                max={240}
                value={durationMin}
                disabled={isKeyEditMode}
                onChange={(e) => setDurationMin(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chính sách hiển thị đáp án
              </label>
              <select
                value={showAnswersPolicy}
                onChange={(e) =>
                  setShowAnswersPolicy(
                    e.target.value as 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER',
                  )
                }
                className="w-full rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm"
              >
                <option value="AFTER_SUBMIT">
                  Ngay sau khi nộp bài
                </option>
                <option value="AFTER_CLOSE">
                  Sau khi đóng đề
                </option>
                <option value="NEVER">Không hiển thị đáp án</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Thời điểm mở đề *
              </label>
              <input
                type="datetime-local"
                value={openAt}
                disabled={isKeyEditMode}
                onChange={(e) => setOpenAt(e.target.value)}
                className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Thời điểm đóng đề *
              </label>
              <input
                type="datetime-local"
                value={closeAt}
                onChange={(e) => setCloseAt(e.target.value)}
                className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số lượt làm tối đa
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={unlimitedAttempts}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(e.target.value)}
                  className="w-28 rounded-xl border border-brand-200 px-3 py-2 text-sm disabled:bg-slate-100"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={unlimitedAttempts}
                    onChange={(e) => setUnlimitedAttempts(e.target.checked)}
                    className="h-4 w-4 rounded border-brand-300 text-brand-600"
                  />
                  <span>Không giới hạn</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  disabled={isKeyEditMode}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 rounded border-brand-300 text-brand-600"
                />
                <span>Xáo trộn câu hỏi</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  disabled={isKeyEditMode}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded border-brand-300 text-brand-600"
                />
                <span>Xáo trộn đáp án</span>
              </label>
            </div>
          </div>

          {isKeyEditMode ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-sun-800">
                Lý do chỉnh sửa đáp án / gia hạn (Bắt buộc) *
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Sửa đáp án câu 3 từ B sang C..."
                className="w-full rounded-xl border border-sun-300 bg-sun-50/40 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
          ) : null}

          {/* Question Builder & CSV Import Toolbar */}
          <div className="border-t border-brand-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Danh sách Câu hỏi ({questions.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Mỗi câu hỏi cần tối thiểu 2 lựa chọn và 1 đáp án đúng duy nhất.
                </p>
              </div>
              {!isKeyEditMode ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCsvPanel((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-brand-600" />
                    <span>Nhập câu hỏi CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((prev) => [...prev, createEmptyQuestion()])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm câu hỏi</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* CSV Import Sub-Panel */}
            {showCsvPanel && !isKeyEditMode ? (
              <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    Nhập câu hỏi hàng loạt từ tệp CSV
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvText(SAMPLE_QUIZ_CSV)}
                      className="rounded border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                    >
                      Chèn CSV mẫu
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                      <Upload className="h-3 w-3" />
                      <span>Chọn tệp .csv</span>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={(e) => void handleCsvFileUpload(e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Định dạng cột:{' '}
                  <code>
                    stem, optionA, optionB, optionC, optionD, correct(A-D hoặc 1-4),
                    explanation, difficulty, topicTag
                  </code>
                </p>
                <textarea
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="Dán nội dung CSV vào đây..."
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs"
                />
                {csvErrors.length > 0 ? (
                  <ul className="mt-2 space-y-1 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-800">
                    {csvErrors.map((err, idx) => (
                      <li key={idx}>
                        Dòng {err.rowNumber}: {err.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={importingCsv}
                    onClick={() => void handleImportCsv()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                  >
                    {importingCsv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Kiểm tra &amp; Thêm vào đề</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Question Cards */}
            <div className="mt-3 space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id ?? `q-${qIdx}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                        Câu {qIdx + 1}
                      </span>
                      {q.difficulty ? (
                        <StatusBadge
                          tone="neutral"
                          label={
                            q.difficulty === 'EASY'
                              ? 'Dễ'
                              : q.difficulty === 'HARD'
                                ? 'Khó'
                                : 'Trung bình'
                          }
                        />
                      ) : null}
                    </div>
                    {!isKeyEditMode && questions.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.filter((_, idx) => idx !== qIdx),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa câu</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-2.5 grid gap-3 sm:grid-cols-4">
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Nội dung câu hỏi *
                      </label>
                      <input
                        type="text"
                        value={q.stem}
                        disabled={isKeyEditMode}
                        onChange={(e) =>
                          updateQuestion(qIdx, (prev) => ({
                            ...prev,
                            stem: e.target.value,
                          }))
                        }
                        placeholder="Nhập nội dung câu hỏi..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Độ khó
                      </label>
                      <select
                        value={q.difficulty ?? 'MEDIUM'}
                        disabled={isKeyEditMode}
                        onChange={(e) =>
                          updateQuestion(qIdx, (prev) => ({
                            ...prev,
                            difficulty: e.target.value as
                              | 'EASY'
                              | 'MEDIUM'
                              | 'HARD',
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                      >
                        <option value="EASY">Dễ</option>
                        <option value="MEDIUM">Trung bình</option>
                        <option value="HARD">Khó</option>
                      </select>
                    </div>
                  </div>

                  {/* Options */}
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Phương án trả lời (chọn 1 đáp án đúng)
                      </span>
                      {!isKeyEditMode && q.options.length < 6 ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(qIdx, (prev) => ({
                              ...prev,
                              options: [
                                ...prev.options,
                                { text: '', isCorrect: false },
                              ],
                            }))
                          }
                          className="text-[11px] font-semibold text-brand-700 hover:underline"
                        >
                          + Thêm lựa chọn
                        </button>
                      ) : null}
                    </div>

                    {q.options.map((opt, optIdx) => (
                      <div key={opt.id ?? optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-q-${qIdx}`}
                          checked={Boolean(opt.isCorrect)}
                          onChange={() => handleCorrectOptionChange(qIdx, optIdx)}
                          aria-label={`Đáp án đúng cho câu ${qIdx + 1}`}
                          className="h-4 w-4 shrink-0 text-emerald-600"
                        />
                        <span className="w-5 shrink-0 text-center font-mono text-xs font-bold text-slate-500">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        <input
                          type="text"
                          value={opt.text}
                          disabled={isKeyEditMode}
                          onChange={(e) =>
                            updateQuestion(qIdx, (prev) => ({
                              ...prev,
                              options: prev.options.map((item, idx) =>
                                idx === optIdx
                                  ? { ...item, text: e.target.value }
                                  : item,
                              ),
                            }))
                          }
                          placeholder={`Phương án ${String.fromCharCode(65 + optIdx)}`}
                          className={`flex-1 rounded-lg border px-2.5 py-1.5 text-sm disabled:bg-slate-100 ${
                            opt.isCorrect
                              ? 'border-emerald-300 bg-emerald-50/50'
                              : 'border-slate-300 bg-white'
                          }`}
                        />
                        {!isKeyEditMode && q.options.length > 2 ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(qIdx, (prev) => {
                                const nextOpts = prev.options.filter(
                                  (_, idx) => idx !== optIdx,
                                );
                                if (!nextOpts.some((o) => o.isCorrect) && nextOpts[0]) {
                                  nextOpts[0] = { ...nextOpts[0], isCorrect: true };
                                }
                                return { ...prev, options: nextOpts };
                              })
                            }
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {/* Explanation */}
                  <div className="mt-3">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Giải thích đáp án (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={q.explanation ?? ''}
                      onChange={(e) =>
                        updateQuestion(qIdx, (prev) => ({
                          ...prev,
                          explanation: e.target.value,
                        }))
                      }
                      placeholder="Giải thích lý do đáp án đúng..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>
                {isKeyEditMode
                  ? 'Lưu đáp án & Chấm lại'
                  : editingQuiz
                    ? 'Lưu thay đổi'
                    : 'Tạo bài kiểm tra (Bản nháp)'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Duplicate Quiz Modal                                                    */
/* -------------------------------------------------------------------------- */

interface DuplicateQuizModalProps {
  open: boolean;
  quizTitle: string;
  quizId: string;
  currentClassId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function DuplicateQuizModal({
  open,
  quizTitle,
  quizId,
  currentClassId,
  onClose,
  onSuccess,
}: DuplicateQuizModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [classes, setClasses] = useState<ClassWithDetailsDto[]>([]);
  const [targetClassId, setTargetClassId] = useState(currentClassId);
  const [targetCourse, setTargetCourse] = useState<CourseEntity | null>(null);
  const [targetChapterId, setTargetChapterId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setNewTitle(`${quizTitle} (Bản sao)`);
    setTargetClassId(currentClassId);
    setLoadingTargets(true);
    provider.classes
      .list({ scope: 'teaching' })
      .then((list) => {
        const openClasses = list.filter((c) => c.status === ClassStatus.OPEN);
        setClasses(openClasses.length > 0 ? openClasses : list);
      })
      .catch(() => setClasses([]))
      .finally(() => setLoadingTargets(false));
  }, [currentClassId, open, provider.classes, quizTitle]);

  useEffect(() => {
    if (!open || !targetClassId) {
      return;
    }
    const cls = classes.find((c) => c.id === targetClassId);
    if (!cls) {
      return;
    }
    provider.courses
      .getById(cls.courseId)
      .then((course) => {
        setTargetCourse(course);
        setTargetChapterId(course.chapters[0]?.id ?? '');
      })
      .catch(() => {
        setTargetCourse(null);
        setTargetChapterId('');
      });
  }, [classes, open, provider.courses, targetClassId]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassId || !targetChapterId) {
      toast.warning('Vui lòng chọn lớp đích và chương đích.');
      return;
    }
    setSaving(true);
    try {
      await provider.quizzes.duplicate(quizId, {
        targetClassId,
        targetChapterId,
        title: newTitle.trim() || undefined,
      });
      syncLocalCounts();
      toast.success('Đã nhân bản bài kiểm tra sang lớp/chương đích.');
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể nhân bản bài kiểm tra.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Copy className="h-4 w-4 text-brand-600" />
            <span>Nhân bản Bài kiểm tra</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Lớp học phần đích *
            </label>
            <select
              value={targetClassId}
              disabled={loadingTargets}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chương đích *
            </label>
            <select
              value={targetChapterId}
              onChange={(e) => setTargetChapterId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(targetCourse?.chapters ?? []).map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.order}. {ch.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tiêu đề mới
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !targetChapterId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Xác nhận nhân bản</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Grant Extra Attempt Modal                                               */
/* -------------------------------------------------------------------------- */

interface GrantExtraAttemptModalProps {
  open: boolean;
  quizId: string;
  quizTitle: string;
  enrollments: ClassEnrollmentItemDto[];
  onClose: () => void;
  onSuccess: () => void;
}

export function GrantExtraAttemptModal({
  open,
  quizId,
  quizTitle,
  enrollments,
  onClose,
  onSuccess,
}: GrantExtraAttemptModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [studentId, setStudentId] = useState('');
  const [extraAttempts, setExtraAttempts] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStudentId(enrollments[0]?.studentId ?? '');
      setExtraAttempts('1');
    }
  }, [enrollments, open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Number(extraAttempts);
    if (!studentId || !Number.isInteger(count) || count < 1) {
      toast.warning('Vui lòng chọn sinh viên và nhập số lượt cộng thêm >= 1.');
      return;
    }
    setSaving(true);
    try {
      await provider.quizzes.grantExtraAttempt(quizId, {
        studentId,
        extraAttempts: count,
      });
      syncLocalCounts();
      toast.success(`Đã cấp thêm ${count} lượt làm bài cho sinh viên.`);
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cấp thêm lượt làm bài.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-brand-600" />
            <span>Cấp thêm lượt làm bài</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <p className="text-xs text-slate-600">
            Bài kiểm tra: <strong>{quizTitle}</strong>
          </p>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chọn Sinh viên trong lớp *
            </label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {enrollments.length === 0 ? (
                <option value="">-- Lớp chưa có sinh viên ghi danh --</option>
              ) : (
                enrollments.map((en) => (
                  <option key={en.studentId} value={en.studentId}>
                    {en.studentCode ? `${en.studentCode} — ` : ''}
                    {en.fullName} ({en.email})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Số lượt cộng thêm *
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={extraAttempts}
              onChange={(e) => setExtraAttempts(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !studentId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Cấp thêm lượt</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Quiz Lock Modal (Whole Class & Per-Student)                             */
/* -------------------------------------------------------------------------- */

interface QuizLockModalProps {
  open: boolean;
  quiz: QuizListItemDto;
  enrollments: ClassEnrollmentItemDto[];
  isClosed?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function QuizLockModal({
  open,
  quiz,
  enrollments,
  isClosed = false,
  onClose,
  onSuccess,
}: QuizLockModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [isLockedForClass, setIsLockedForClass] = useState(false);
  const [lockedStudentIds, setLockedStudentIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setIsLockedForClass(Boolean(quiz.isLockedForClass));
      setLockedStudentIds(quiz.lockedStudentIds ? [...quiz.lockedStudentIds] : []);
      setSearch('');
    }
  }, [open, quiz.isLockedForClass, quiz.lockedStudentIds]);

  const filteredEnrollments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrollments;
    return enrollments.filter(
      (en) =>
        en.studentCode.toLowerCase().includes(q) ||
        en.fullName.toLowerCase().includes(q) ||
        en.email.toLowerCase().includes(q),
    );
  }, [enrollments, search]);

  if (!open) {
    return null;
  }

  const toggleStudentLock = (studentId: string) => {
    setLockedStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId],
    );
  };

  const handleLockAllFiltered = () => {
    const targetIds = filteredEnrollments.map((en) => en.studentId);
    setLockedStudentIds((prev) => Array.from(new Set([...prev, ...targetIds])));
  };

  const handleUnlockAll = () => {
    if (!search.trim()) {
      setLockedStudentIds([]);
      return;
    }
    const visibleSet = new Set(filteredEnrollments.map((en) => en.studentId));
    setLockedStudentIds((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể thay đổi trạng thái khóa bài kiểm tra.');
      return;
    }
    setSaving(true);
    try {
      await provider.quizzes.updateLock(quiz.id, {
        isLockedForClass,
        lockedStudentIds,
      });
      syncLocalCounts();
      toast.success(`Đã cập nhật cấu hình khóa cho bài kiểm tra "${quiz.title}".`);
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể cập nhật trạng thái khóa bài kiểm tra.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Khóa bài kiểm tra trắc nghiệm"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Lock className="h-4 w-4 text-brand-600" />
              <span>Khóa bài kiểm tra trắc nghiệm</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{quiz.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1 text-slate-400 hover:bg-brand-50 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-1 flex-col gap-4 overflow-y-auto p-5"
        >
          <div className="flex items-start gap-2.5 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2.5 text-xs text-sun-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sun-700" />
            <span>
              Tính năng khóa chỉ áp dụng cho bài kiểm tra trắc nghiệm. Video bài giảng luôn mở cho sinh viên.
            </span>
          </div>

          {/* Whole class toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3.5">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Khóa cả lớp học phần
              </p>
              <p className="text-xs text-slate-600">
                Khi bật, toàn bộ sinh viên trong lớp tạm thời không thể bắt đầu hoặc làm bài kiểm tra này.
              </p>
            </div>
            <input
              type="checkbox"
              checked={isLockedForClass}
              onChange={(e) => setIsLockedForClass(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-brand-300 text-brand-600 focus:ring-brand-600"
            />
          </label>

          {/* Per-student lock list */}
          <div className="space-y-3 rounded-xl border border-brand-100 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Users className="h-4 w-4 text-brand-600" />
                <span>
                  Khóa theo từng sinh viên ({lockedStudentIds.length}/{enrollments.length} đang khóa)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLockAllFiltered}
                  disabled={filteredEnrollments.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-sun-300 bg-sun-50 px-2.5 py-1 text-[11px] font-semibold text-sun-800 hover:bg-sun-100 disabled:opacity-50"
                >
                  <Lock className="h-3 w-3" />
                  <span>Khóa tất cả SV chọn</span>
                </button>
                <button
                  type="button"
                  onClick={handleUnlockAll}
                  disabled={lockedStudentIds.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50"
                >
                  <Unlock className="h-3 w-3" />
                  <span>Mở khóa tất cả SV</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm sinh viên theo MSSV, họ tên hoặc email..."
                className="w-full rounded-xl border border-brand-200 bg-brand-50/30 py-2 pl-9 pr-3 text-xs focus:border-brand-600 focus:bg-white focus:outline-none"
              />
            </div>

            {filteredEnrollments.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                {enrollments.length === 0
                  ? 'Lớp chưa có sinh viên ghi danh.'
                  : 'Không tìm thấy sinh viên phù hợp.'}
              </p>
            ) : (
              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {filteredEnrollments.map((en) => {
                  const checked = lockedStudentIds.includes(en.studentId);
                  return (
                    <label
                      key={en.studentId}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition ${
                        checked ? 'bg-sun-50/70' : 'bg-white hover:bg-brand-50/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {en.studentCode ? (
                            <span className="mr-1.5 font-mono text-brand-700">
                              {en.studentCode}
                            </span>
                          ) : null}
                          {en.fullName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{en.email}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {checked ? (
                          <StatusBadge tone="sun" label="Đang khóa" />
                        ) : (
                          <StatusBadge tone="success" label="Được làm" />
                        )}
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStudentLock(en.studentId)}
                          className="h-4 w-4 rounded border-brand-300 text-brand-600 focus:ring-brand-600"
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-brand-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Lưu cấu hình khóa</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
