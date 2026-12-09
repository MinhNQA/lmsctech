'use client';

import {
  ALLOWED_SUPPLEMENT_EXTENSIONS,
  CourseEntity,
  CourseStatus,
} from '@lms/shared';
import {
  AlertCircle,
  AlertTriangle,
  Film,
  FileText,
  Link2,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { ClientApiError } from '@/lib/data-provider/types';
import {
  formatBytes,
  inferMaterialMimeType,
  isAllowedMaterialExtension,
} from '@/lib/format';

/* -------------------------------------------------------------------------- */
/* 1. Create / Edit Course Modal                                              */
/* -------------------------------------------------------------------------- */

interface CourseFormModalProps {
  open: boolean;
  editingCourse: CourseEntity | null;
  onClose: () => void;
  onSuccess: (course: CourseEntity) => void;
}

export function CourseFormModal({
  open,
  editingCourse,
  onClose,
  onSuccess,
}: CourseFormModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [credits, setCredits] = useState('3');
  const [status, setStatus] = useState<CourseStatus>(CourseStatus.PUBLISHED);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    if (editingCourse) {
      setCode(editingCourse.code);
      setTitle(editingCourse.title);
      setSubjectCode(editingCourse.subjectCode);
      setSubjectName(editingCourse.subjectName);
      setCredits(String(editingCourse.credits));
      setStatus(editingCourse.status);
      setDescription(editingCourse.description ?? '');
    } else {
      setCode('');
      setTitle('');
      setSubjectCode('');
      setSubjectName('');
      setCredits('3');
      setStatus(CourseStatus.PUBLISHED);
      setDescription('');
    }
  }, [editingCourse, open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!editingCourse && !code.trim()) {
      setErrorMsg('Vui lòng nhập mã khóa học.');
      return;
    }
    if (!title.trim() || !subjectCode.trim() || !subjectName.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ tên khóa học, mã môn và tên môn học.');
      return;
    }
    const parsedCredits = Number(credits);
    if (!Number.isFinite(parsedCredits) || parsedCredits < 1 || parsedCredits > 15) {
      setErrorMsg('Số tín chỉ phải nằm trong khoảng 1 đến 15.');
      return;
    }

    setSaving(true);
    try {
      let saved: CourseEntity;
      if (editingCourse) {
        saved = await provider.courses.update(editingCourse.id, {
          title: title.trim(),
          subjectCode: subjectCode.trim().toUpperCase(),
          subjectName: subjectName.trim(),
          credits: parsedCredits,
          status,
          description: description.trim() || undefined,
        });
        toast.success(`Đã cập nhật khóa học "${saved.title}".`);
      } else {
        saved = await provider.courses.create({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          subjectCode: subjectCode.trim().toUpperCase(),
          subjectName: subjectName.trim(),
          credits: parsedCredits,
          status,
          description: description.trim() || undefined,
        });
        toast.success(`Đã tạo khóa học "${saved.title}".`);
      }
      syncLocalCounts();
      onSuccess(saved);
      onClose();
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu thông tin khóa học.';
      setErrorMsg(msg);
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
              {editingCourse ? 'Chỉnh sửa khóa học' : 'Tạo khóa học mẫu mới'}
            </h3>
            <p className="text-xs text-slate-500">
              {editingCourse
                ? `Mã khóa học: ${editingCourse.code}`
                : 'Khóa học mẫu làm khung đề cương cho các lớp học phần'}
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã khóa học *
              </label>
              <input
                type="text"
                disabled={Boolean(editingCourse)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: CTECH-NET301"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Trạng thái
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CourseStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={CourseStatus.PUBLISHED}>Đã xuất bản (PUBLISHED)</option>
                <option value={CourseStatus.DRAFT}>Bản nháp (DRAFT)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên khóa học *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Lập trình Mạng & Socket"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã môn học *
              </label>
              <input
                type="text"
                value={subjectCode}
                onChange={(e) => setSubjectCode(e.target.value)}
                placeholder="VD: NET301"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên môn học *
              </label>
              <input
                type="text"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="VD: Mạng máy tính nâng cao"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số tín chỉ *
              </label>
              <input
                type="number"
                min={1}
                max={15}
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mô tả ngắn
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mục tiêu, nội dung chính của khóa học..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{editingCourse ? 'Lưu thay đổi' : 'Tạo khóa học'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Add Video Modal                                                         */
/* -------------------------------------------------------------------------- */

const SAMPLE_VIDEOS = [
  {
    label: 'Video mẫu 1 (100s)',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    durationSec: 100,
  },
  {
    label: 'Video mẫu 2 (180s)',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    durationSec: 180,
  },
] as const;

interface AddVideoModalProps {
  open: boolean;
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  onClose: () => void;
  onSuccess: (updated: CourseEntity) => void;
}

export function AddVideoModal({
  open,
  courseId,
  lessonId,
  lessonTitle,
  onClose,
  onSuccess,
}: AddVideoModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [durationSec, setDurationSec] = useState('120');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setUrl('');
      setDurationSec('120');
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    const parsedDuration = Number(durationSec);
    if (!title.trim() || !url.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề và đường dẫn video.');
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setErrorMsg('Thời lượng video phải lớn hơn 0 giây.');
      return;
    }

    setSaving(true);
    try {
      const updated = await provider.courses.addLessonVideo(courseId, lessonId, {
        title: title.trim(),
        url: url.trim(),
        durationSec: Math.round(parsedDuration),
      });
      syncLocalCounts();
      toast.success(`Đã thêm video "${title.trim()}" vào bài học.`);
      onSuccess(updated);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thêm video vào bài học.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Film className="h-5 w-5 text-ptit-red-700" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Thêm Video bài giảng
              </h3>
              <p className="text-xs text-slate-500">Bài học: {lessonTitle}</p>
            </div>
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              Điền nhanh URL mẫu:
            </span>
            {SAMPLE_VIDEOS.map((sample) => (
              <button
                key={sample.url}
                type="button"
                onClick={() => {
                  setUrl(sample.url);
                  setDurationSec(String(sample.durationSec));
                  if (!title.trim()) {
                    setTitle('Video bài giảng minh họa');
                  }
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tiêu đề Video *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Video 1.1: Giới thiệu tổng quan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Đường dẫn Video (MP4/URL) *
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Thời lượng (giây) *
            </label>
            <input
              type="number"
              min={1}
              value={durationSec}
              onChange={(e) => setDurationSec(e.target.value)}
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Thêm Video</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Upload / Link Material Modal                                            */
/* -------------------------------------------------------------------------- */

interface AddMaterialModalProps {
  open: boolean;
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  onClose: () => void;
  onSuccess: (updated: CourseEntity) => void;
}

export function AddMaterialModal({
  open,
  courseId,
  lessonId,
  lessonTitle,
  onClose,
  onSuccess,
}: AddMaterialModalProps) {
  const toast = useToast();
  const { provider, syncLocalCounts } = useDataProvider();

  const [mode, setMode] = useState<'upload' | 'link'>('upload');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [sizeBytes, setSizeBytes] = useState('256000');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode('upload');
      setTitle('');
      setFile(null);
      setUrl('');
      setSizeBytes('256000');
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setErrorMsg(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (!isAllowedMaterialExtension(selected.name)) {
      setErrorMsg(
        `Định dạng tệp không hợp lệ. Chỉ chấp nhận: ${ALLOWED_SUPPLEMENT_EXTENSIONS.join(', ')}.`,
      );
      setFile(null);
      event.target.value = '';
      return;
    }
    setFile(selected);
    if (!title.trim()) {
      setTitle(selected.name);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setSaving(true);

    try {
      let updated: CourseEntity;
      if (mode === 'upload') {
        if (!file) {
          setErrorMsg('Vui lòng chọn tệp tài liệu để tải lên.');
          setSaving(false);
          return;
        }
        updated = await provider.courses.uploadLessonMaterial(
          courseId,
          lessonId,
          file,
          title.trim() || file.name,
        );
      } else {
        if (!title.trim() || !url.trim()) {
          setErrorMsg('Vui lòng nhập tên và đường dẫn tài liệu.');
          setSaving(false);
          return;
        }
        const parsedSize = Number(sizeBytes);
        updated = await provider.courses.addLessonMaterial(courseId, lessonId, {
          title: title.trim(),
          url: url.trim(),
          mimeType: inferMaterialMimeType(url.trim() || title.trim()),
          sizeBytes: Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 1024,
        });
      }

      syncLocalCounts();
      toast.success('Đã thêm tài liệu học tập vào bài học.');
      onSuccess(updated);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thêm tài liệu vào bài học.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-ptit-red-700" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Thêm Tài liệu bài học
              </h3>
              <p className="text-xs text-slate-500">Bài học: {lessonTitle}</p>
            </div>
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

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition ${
              mode === 'upload'
                ? 'bg-white text-ptit-red-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Tải tệp lên (Multipart)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('link');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition ${
              mode === 'link'
                ? 'bg-white text-ptit-red-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Gắn liên kết URL</span>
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

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên hiển thị tài liệu *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Slide Chương 1.pdf"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {mode === 'upload' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chọn tệp ({ALLOWED_SUPPLEMENT_EXTENSIONS.join(', ')}) *
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-ptit-red-400 hover:bg-ptit-red-50/30">
                <Upload className="h-6 w-6 text-ptit-red-700" />
                <span className="mt-2 text-xs font-semibold text-slate-700">
                  {file ? file.name : 'Nhấn để chọn tệp tài liệu từ máy tính'}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  {file
                    ? `Dung lượng: ${formatBytes(file.size)}`
                    : 'Hỗ trợ .pdf, .ppt, .pptx, .doc, .docx'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.ppt,.pptx,.doc,.docx"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Đường dẫn tài liệu *
                </label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="/uploads/samples/tai-lieu.pdf hoặc https://..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kích thước ước tính (bytes)
                </label>
                <input
                  type="number"
                  min={1}
                  value={sizeBytes}
                  onChange={(e) => setSizeBytes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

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
              className="inline-flex items-center gap-1.5 rounded-lg bg-ptit-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-ptit-red-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{mode === 'upload' ? 'Tải lên' : 'Lưu tài liệu'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Delete Warning Confirmation Modal (MEDIA_IN_USE_CONFIRM_REQUIRED)       */
/* -------------------------------------------------------------------------- */

export interface MediaDeleteWarningState {
  title: string;
  targetLabel: string;
  viewCount: number;
  downloadCount: number;
  message?: string;
  onConfirm: () => Promise<void>;
}

interface DeleteConfirmModalProps {
  warning: MediaDeleteWarningState | null;
  confirming: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function MediaInUseConfirmModal({
  warning,
  confirming,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  if (!warning) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-bold text-slate-900">
              Cảnh báo xóa học liệu đang được sử dụng
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Đối tượng: <strong className="text-slate-900">{warning.title}</strong> (
              {warning.targetLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
          <p className="font-semibold">
            {warning.message ||
              'Học liệu này đã phát sinh lượt tương tác từ sinh viên:'}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-white px-3 py-2 text-center shadow-sm">
              <div className="text-[11px] text-slate-500">Lượt xem Video</div>
              <div className="text-base font-bold text-ptit-red-700">
                {warning.viewCount}
              </div>
            </div>
            <div className="rounded-lg bg-white px-3 py-2 text-center shadow-sm">
              <div className="text-[11px] text-slate-500">Lượt tải Tài liệu</div>
              <div className="text-base font-bold text-ptit-red-700">
                {warning.downloadCount}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-amber-800">
            Nếu xác nhận xóa, dữ liệu học liệu này sẽ bị gỡ khỏi đề cương (truyền{' '}
            <code>?confirm=true</code>).
          </p>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={confirming}
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Giữ lại
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {confirming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Xác nhận xóa (?confirm=true)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
