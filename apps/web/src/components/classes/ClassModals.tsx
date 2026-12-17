'use client';

import {
  ClassWithDetailsDto,
  CourseEntity,
  EnrollImportResultDto,
  EnrollImportRowDto,
  LecturerOptionDto,
} from '@lms/shared';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';

/* -------------------------------------------------------------------------- */
/* 1. Create / Edit Class Modal                                               */
/* -------------------------------------------------------------------------- */

interface ClassFormModalProps {
  open: boolean;
  editingClass: ClassWithDetailsDto | null;
  courses: CourseEntity[];
  lecturers: LecturerOptionDto[];
  onClose: () => void;
  onSuccess: (saved: ClassWithDetailsDto) => void;
}

function parseYearFromTermCode(term: string): number | null {
  const match = term.match(/(20\d{2}|19\d{2})/);
  if (!match) {
    return null;
  }
  const parsed = Number(match[1]);
  return parsed >= 2000 && parsed <= 2100 ? parsed : null;
}

export function ClassFormModal({
  open,
  editingClass,
  courses,
  lecturers,
  onClose,
  onSuccess,
}: ClassFormModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lecturerId, setLecturerId] = useState('');
  const [termCode, setTermCode] = useState('2026-HK1');
  const [year, setYear] = useState('2026');
  const [yearManuallyEdited, setYearManuallyEdited] = useState(false);
  const [maxStudents, setMaxStudents] = useState('45');
  const [schedule, setSchedule] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    if (editingClass) {
      setCode(editingClass.code);
      setName(editingClass.name);
      setCourseId(editingClass.courseId);
      setLecturerId(editingClass.lecturerId);
      setTermCode(editingClass.termCode);
      const resolvedYear =
        editingClass.year ?? parseYearFromTermCode(editingClass.termCode) ?? 2026;
      setYear(String(resolvedYear));
      setYearManuallyEdited(true);
      setMaxStudents(String(editingClass.maxStudents));
      setSchedule(editingClass.schedule ?? '');
      setDescription(editingClass.description ?? '');
    } else {
      setCode('');
      setName('');
      setCourseId(courses[0]?.id ?? '');
      setLecturerId(lecturers[0]?.id ?? '');
      setTermCode('2026-HK1');
      setYear('2026');
      setYearManuallyEdited(false);
      setMaxStudents('45');
      setSchedule('');
      setDescription('');
    }
  }, [courses, editingClass, lecturers, open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!editingClass && !code.trim()) {
      setErrorMsg('Vui lòng nhập mã lớp học phần.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên lớp học phần.');
      return;
    }
    if (!editingClass && !courseId) {
      setErrorMsg('Vui lòng chọn khóa học mẫu.');
      return;
    }
    if (!lecturerId) {
      setErrorMsg('Vui lòng chọn giảng viên phụ trách.');
      return;
    }
    if (!termCode.trim()) {
      setErrorMsg('Vui lòng nhập mã học kỳ.');
      return;
    }
    const parsedYear = Number(year);
    if (!Number.isFinite(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      setErrorMsg('Năm học phải nằm trong khoảng 2000 đến 2100.');
      return;
    }
    const parsedMax = Number(maxStudents);
    if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      setErrorMsg('Sĩ số tối đa phải nằm trong khoảng 1 đến 500.');
      return;
    }

    setSaving(true);
    try {
      let saved: ClassWithDetailsDto;
      if (editingClass) {
        saved = await provider.classes.update(editingClass.id, {
          name: name.trim(),
          year: Math.round(parsedYear),
          lecturerId,
          maxStudents: Math.round(parsedMax),
          schedule: schedule.trim() || undefined,
          description: description.trim() || undefined,
        });
        toast.success(`Đã cập nhật lớp "${saved.name}".`);
      } else {
        saved = await provider.classes.create({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          courseId,
          termCode: termCode.trim(),
          year: Math.round(parsedYear),
          lecturerId,
          maxStudents: Math.round(parsedMax),
          schedule: schedule.trim() || undefined,
          description: description.trim() || undefined,
        });
        toast.success(`Đã mở lớp "${saved.name}" thành công.`);
      }
      syncLocalCounts();
      onSuccess(saved);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu thông tin lớp học phần.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingClass ? 'Chỉnh sửa lớp học phần' : 'Mở lớp học phần mới'}
            </h3>
            <p className="text-xs text-slate-500">
              {editingClass
                ? `Mã lớp: ${editingClass.code}`
                : 'Chọn khóa học mẫu, giảng viên phụ trách và sĩ số tối đa'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã lớp học phần *
              </label>
              <input
                type="text"
                disabled={Boolean(editingClass)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: WEB2601"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Học kỳ *
              </label>
              <input
                type="text"
                disabled={Boolean(editingClass)}
                value={termCode}
                onChange={(e) => {
                  const nextTerm = e.target.value;
                  setTermCode(nextTerm);
                  if (!yearManuallyEdited) {
                    const parsed = parseYearFromTermCode(nextTerm);
                    if (parsed !== null) {
                      setYear(String(parsed));
                    }
                  }
                }}
                placeholder="VD: 2026-HK1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Năm học *
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setYearManuallyEdited(true);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên lớp học phần *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Phát triển Web"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Khóa học mẫu *
            </label>
            <select
              disabled={Boolean(editingClass)}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="">-- Chọn khóa học --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Giảng viên phụ trách *
              </label>
              <select
                value={lecturerId}
                onChange={(e) => setLecturerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Chọn giảng viên --</option>
                {lecturers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} ({l.username})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Sĩ số tối đa *
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={maxStudents}
                onChange={(e) => setMaxStudents(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Lịch học &amp; Phòng học
            </label>
            <input
              type="text"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="VD: Thứ 3 (07:30 - 10:00), Phòng A203"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mô tả lớp học
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú thêm cho giảng viên và sinh viên..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{editingClass ? 'Lưu thay đổi' : 'Mở lớp học phần'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Enroll Import CSV Modal                                                 */
/* -------------------------------------------------------------------------- */

const SAMPLE_ENROLL_CSV = `studentCode
SV001
SV002
SV003`;

function parseStudentCodeCsv(text: string): EnrollImportRowDto[] {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return [];
  }
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return [];
  }

  const firstCols = lines[0].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
  const lowerFirst = firstCols.map((c) => c.toLowerCase());
  const headerIdx = lowerFirst.indexOf('studentcode');
  const hasHeader =
    headerIdx >= 0 ||
    lowerFirst.includes('masv') ||
    lowerFirst.includes('student_code');

  const colIndex = headerIdx >= 0 ? headerIdx : 0;
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.map((line, index) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    return {
      rowNumber: index + 1,
      studentCode: (cols[colIndex] ?? '').trim(),
    };
  });
}

interface EnrollImportModalProps {
  open: boolean;
  classId: string;
  className: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function EnrollImportModal({
  open,
  classId,
  className,
  onClose,
  onSuccess,
}: EnrollImportModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [csvText, setCsvText] = useState(SAMPLE_ENROLL_CSV);
  const [previewResult, setPreviewResult] =
    useState<EnrollImportResultDto | null>(null);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedRows = useMemo(() => parseStudentCodeCsv(csvText), [csvText]);

  useEffect(() => {
    if (open) {
      setPreviewResult(null);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const content = await file.text();
    setCsvText(content);
    setPreviewResult(null);
    setErrorMsg(null);
    event.target.value = '';
  };

  const handleDownloadSample = () => {
    const blob = new Blob([`${SAMPLE_ENROLL_CSV}\n`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mau-ghi-danh-sinh-vien.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  const handleDryRun = async () => {
    setErrorMsg(null);
    if (parsedRows.length === 0) {
      setErrorMsg('Không có mã sinh viên nào trong dữ liệu CSV.');
      return;
    }
    setRunning(true);
    try {
      const result = await provider.classes.importEnrollments(classId, {
        rows: parsedRows,
        dryRun: true,
      });
      setPreviewResult(result);
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể kiểm tra dữ liệu CSV ghi danh.',
      );
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!previewResult || previewResult.validCount === 0) {
      return;
    }
    setRunning(true);
    setErrorMsg(null);
    try {
      const result = await provider.classes.importEnrollments(classId, {
        rows: parsedRows,
        dryRun: false,
      });
      syncLocalCounts();
      toast.success(
        `Đã ghi danh thành công ${result.enrolledCount}/${result.totalRows} sinh viên vào lớp.`,
      );
      onSuccess();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Import ghi danh thất bại.',
      );
    } finally {
      setRunning(false);
    }
  };

  const projectedCount = previewResult
    ? previewResult.currentEnrolled + previewResult.validCount
    : null;
  const capacityExceeded =
    previewResult !== null &&
    projectedCount !== null &&
    projectedCount > previewResult.maxStudents;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Nhập danh sách Sinh viên (CSV)
            </h3>
            <p className="text-xs text-slate-500">
              Lớp: <strong>{className}</strong> · Nhập cột{' '}
              <code className="font-mono text-brand-700">studentCode</code> hoặc mỗi
              dòng một Mã sinh viên
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5 text-brand-700" />
              <span>Chọn tệp .CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải CSV mẫu</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_ENROLL_CSV);
                setPreviewResult(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Nạp mẫu</span>
            </button>
          </div>

          <span className="text-xs text-slate-500">
            Phát hiện: <strong>{parsedRows.length}</strong> dòng
          </span>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreviewResult(null);
          }}
          placeholder="studentCode&#10;SV001&#10;SV002"
          className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-brand-600 focus:bg-white focus:outline-none"
        />

        {errorMsg ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {previewResult ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone="neutral"
                label={`Tổng: ${previewResult.totalRows}`}
              />
              <StatusBadge
                tone="success"
                label={`Hợp lệ: ${previewResult.validCount}`}
              />
              <StatusBadge
                tone={previewResult.errorCount > 0 ? 'danger' : 'neutral'}
                label={`Lỗi: ${previewResult.errorCount}`}
              />
              <StatusBadge
                tone={capacityExceeded ? 'danger' : 'brand'}
                label={`Sĩ số dự kiến sau khi nhập: ${projectedCount} / ${previewResult.maxStudents}`}
              />
            </div>

            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Mã SV</th>
                    <th className="px-3 py-2">Họ tên</th>
                    <th className="px-3 py-2">Trạng thái</th>
                    <th className="px-3 py-2">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {previewResult.rows.map((row) => (
                    <tr key={`${row.rowNumber}-${row.studentCode}`}>
                      <td className="px-3 py-2 font-mono text-slate-500">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                        {row.studentCode || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.fullName ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Hợp lệ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <XCircle className="h-3.5 w-3.5" />
                            Lỗi
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-red-700">
                        {row.errors.length > 0
                          ? row.errors.join('; ')
                          : 'Sẵn sàng ghi danh'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={running || parsedRows.length === 0}
            onClick={() => void handleDryRun()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-300 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Kiểm tra trước</span>
          </button>
          <button
            type="button"
            disabled={running || !previewResult || previewResult.validCount === 0}
            onClick={() => void handleConfirmImport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>
              Xác nhận nhập
              {previewResult && previewResult.validCount > 0
                ? ` (${previewResult.validCount})`
                : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
