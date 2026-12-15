'use client';

import {
  ALLOWED_FORUM_ATTACHMENT_EXTENSIONS,
  ClassPostEntity,
  ClassPostType,
} from '@lms/shared';
import {
  CalendarClock,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Lock,
  MessageSquareText,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shell/EmptyState';
import { StatusBadge } from '@/components/shell/StatusBadge';
import { useToast } from '@/components/shell/ToastProvider';
import { useDataProvider } from '@/lib/data-provider/data-provider.context';
import { resolveApiAssetUrl } from '@/lib/data-provider/rest-api.provider';
import { ClientApiError } from '@/lib/data-provider/types';
import { formatBytes } from '@/lib/format';

interface ClassForumSectionProps {
  classId: string;
  mode: 'student' | 'lecturer';
  isClosed: boolean;
}

const POST_TYPE_META: Record<
  ClassPostType,
  { label: string; tone: 'brand' | 'sun' | 'info' | 'success' }
> = {
  [ClassPostType.ANNOUNCEMENT]: { label: 'Thông báo', tone: 'brand' },
  [ClassPostType.TASK]: { label: 'Nhiệm vụ / Bài tập', tone: 'sun' },
  [ClassPostType.NOTE]: { label: 'Ghi chú', tone: 'info' },
  [ClassPostType.MATERIAL]: { label: 'Tài liệu', tone: 'success' },
};

const FILTER_OPTIONS: readonly { value: ClassPostType | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: ClassPostType.ANNOUNCEMENT, label: 'Thông báo' },
  { value: ClassPostType.TASK, label: 'Nhiệm vụ / Bài tập' },
  { value: ClassPostType.NOTE, label: 'Ghi chú' },
  { value: ClassPostType.MATERIAL, label: 'Tài liệu' },
];

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ClassForumSection({
  classId,
  mode,
  isClosed,
}: ClassForumSectionProps) {
  const { provider } = useDataProvider();
  const toast = useToast();

  const [posts, setPosts] = useState<ClassPostEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<ClassPostType | 'ALL'>('ALL');

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ClassPostEntity | null>(null);
  const [postType, setPostType] = useState<ClassPostType>(ClassPostType.ANNOUNCEMENT);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [deadline, setDeadline] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [externalLinks, setExternalLinks] = useState<{ title: string; url: string }[]>([]);
  const [saving, setSaving] = useState(false);

  const fetchPosts = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      const list = await provider.classPosts.list(classId);
      setPosts(list);
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể tải bài đăng diễn đàn lớp học.',
      );
    } finally {
      setLoading(false);
    }
  }, [classId, provider.classPosts, toast]);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  const filteredPosts = useMemo(() => {
    if (filterType === 'ALL') return posts;
    return posts.filter((p) => p.type === filterType);
  }, [filterType, posts]);

  const resetComposer = () => {
    setEditingPost(null);
    setPostType(ClassPostType.ANNOUNCEMENT);
    setTitle('');
    setContent('');
    setDeadline('');
    setIsPinned(false);
    setFiles([]);
    setLinkTitle('');
    setLinkUrl('');
    setExternalLinks([]);
    setComposerOpen(false);
  };

  const openCreate = () => {
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể đăng bài mới lên diễn đàn.');
      return;
    }
    resetComposer();
    setComposerOpen(true);
  };

  const openEdit = (post: ClassPostEntity) => {
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể chỉnh sửa bài đăng.');
      return;
    }
    setEditingPost(post);
    setPostType(post.type);
    setTitle(post.title);
    setContent(post.content);
    setDeadline(toLocalDateTimeInput(post.deadline));
    setIsPinned(Boolean(post.isPinned));
    setFiles([]);
    setExternalLinks([]);
    setComposerOpen(true);
  };

  const handleAddExternalLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith('/uploads/')) {
      toast.error('Đường dẫn liên kết cần bắt đầu bằng http:// hoặc https://.');
      return;
    }
    setExternalLinks((prev) => [
      ...prev,
      {
        title: linkTitle.trim() || cleanUrl,
        url: cleanUrl,
      },
    ]);
    setLinkTitle('');
    setLinkUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể chỉnh sửa diễn đàn.');
      return;
    }
    if (!title.trim() || !content.trim()) {
      toast.error('Vui lòng nhập đầy đủ tiêu đề và nội dung bài đăng.');
      return;
    }

    setSaving(true);
    try {
      const isoDeadline = deadline.trim() ? new Date(deadline).toISOString() : null;
      if (editingPost) {
        await provider.classPosts.update(classId, editingPost.id, {
          type: postType,
          title: title.trim(),
          content: content.trim(),
          deadline: isoDeadline,
          isPinned,
        });
        toast.success('Đã cập nhật bài đăng diễn đàn.');
      } else {
        await provider.classPosts.create(
          classId,
          {
            type: postType,
            title: title.trim(),
            content: content.trim(),
            deadline: isoDeadline,
            isPinned,
            externalLinks,
          },
          files,
        );
        toast.success('Đã đăng bài lên diễn đàn lớp học.');
      }
      resetComposer();
      await fetchPosts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể lưu bài đăng diễn đàn.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (post: ClassPostEntity) => {
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể xóa bài đăng.');
      return;
    }
    try {
      await provider.classPosts.remove(classId, post.id);
      toast.success('Đã xóa bài đăng khỏi diễn đàn.');
      await fetchPosts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError ? error.message : 'Không thể xóa bài đăng.',
      );
    }
  };

  const handleTogglePin = async (post: ClassPostEntity) => {
    if (isClosed) {
      toast.error('Lớp học phần đã đóng, không thể ghim hoặc bỏ ghim bài đăng.');
      return;
    }
    try {
      await provider.classPosts.update(classId, post.id, {
        isPinned: !post.isPinned,
      });
      toast.success(!post.isPinned ? 'Đã ghim bài đăng.' : 'Đã bỏ ghim bài đăng.');
      await fetchPosts();
    } catch (error) {
      toast.error(
        error instanceof ClientApiError
          ? error.message
          : 'Không thể thay đổi trạng thái ghim.',
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <section className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquareText className="h-4 w-4 text-brand-600" />
              <span>Diễn đàn &amp; Thông báo lớp học ({posts.length})</span>
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Bảng tin đăng thông báo, ghi chú học tập, tài liệu và nhiệm vụ kèm hạn chót (không chấm điểm tự luận trên hệ thống).
            </p>
          </div>

          {mode === 'lecturer' ? (
            <button
              type="button"
              onClick={openCreate}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition ${
                isClosed
                  ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  : 'bg-brand-600 text-white hover:bg-brand-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>Đăng thông báo / nhiệm vụ</span>
            </button>
          ) : null}
        </div>

        {isClosed && mode === 'lecturer' ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-sun-300 bg-sun-50 px-3.5 py-2 text-xs text-sun-800">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Lớp học phần đã đóng. Diễn đàn đang ở chế độ chỉ xem.</span>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = filterType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilterType(opt.value)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'border border-brand-200 bg-brand-50/40 text-brand-800 hover:bg-brand-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Lecturer Composer */}
      {mode === 'lecturer' && composerOpen ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-2xl border border-brand-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-brand-100 pb-3">
            <h4 className="text-sm font-bold text-slate-900">
              {editingPost ? 'Chỉnh sửa bài đăng diễn đàn' : 'Tạo bài đăng mới trên diễn đàn'}
            </h4>
            <button
              type="button"
              onClick={resetComposer}
              aria-label="Đóng biểu mẫu"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại bài đăng
              </label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as ClassPostType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              >
                <option value={ClassPostType.ANNOUNCEMENT}>Thông báo</option>
                <option value={ClassPostType.TASK}>Nhiệm vụ / Bài tập</option>
                <option value={ClassPostType.NOTE}>Ghi chú</option>
                <option value={ClassPostType.MATERIAL}>Tài liệu</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tiêu đề *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Nhiệm vụ tuần 3: Đọc tài liệu và chuẩn bị báo cáo"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nội dung chi tiết *
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập hướng dẫn nhiệm vụ, yêu cầu chuẩn bị hoặc ghi chú cho sinh viên..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-brand-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hạn chót (tùy chọn)
              </label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                />
                <span>Ghim bài đăng lên đầu diễn đàn</span>
              </label>
            </div>
          </div>

          {!editingPost ? (
            <div className="grid gap-4 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5 md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Đính kèm tệp ({ALLOWED_FORUM_ATTACHMENT_EXTENSIONS.join(', ')})
                </p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Chọn tệp đính kèm (tối đa 5 tệp)</span>
                  <input
                    type="file"
                    multiple
                    accept={ALLOWED_FORUM_ATTACHMENT_EXTENSIONS.join(',')}
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []).slice(0, 5);
                      setFiles(picked);
                    }}
                    className="hidden"
                  />
                </label>
                {files.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {files.map((f, idx) => (
                      <li key={`${f.name}-${idx}`} className="flex items-center justify-between gap-2">
                        <span className="truncate">{f.name} ({formatBytes(f.size)})</span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:underline"
                        >
                          Bỏ
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Thêm liên kết tài liệu ngoài
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    placeholder="Tên hiển thị"
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddExternalLink}
                    className="shrink-0 rounded-xl border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                  >
                    Thêm
                  </button>
                </div>
                {externalLinks.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {externalLinks.map((item, idx) => (
                      <li key={`${item.url}-${idx}`} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-brand-700">{item.title}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExternalLinks((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 hover:underline"
                        >
                          Bỏ
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetComposer}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{editingPost ? 'Lưu thay đổi' : 'Đăng bài'}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Posts Feed */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-brand-900/[0.08] bg-white p-10">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span className="ml-2 text-sm text-slate-600">Đang tải diễn đàn lớp học...</span>
        </div>
      ) : filteredPosts.length === 0 ? (
        <EmptyState
          title="Chưa có bài đăng nào"
          description={
            mode === 'lecturer'
              ? 'Hãy đăng thông báo, ghi chú, tài liệu hoặc nhiệm vụ để sinh viên theo dõi.'
              : 'Giảng viên chưa đăng thông báo hoặc nhiệm vụ nào trong mục này.'
          }
          icon={<MessageSquareText className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const meta = POST_TYPE_META[post.type] ?? {
              label: 'Thông báo',
              tone: 'brand' as const,
            };
            const hasDeadline = Boolean(post.deadline);
            const pastDeadline =
              hasDeadline && new Date(post.deadline as string).getTime() < Date.now();

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={meta.tone} label={meta.label} />
                    {post.isPinned ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sun-300 bg-sun-50 px-2.5 py-0.5 text-[11px] font-semibold text-sun-800">
                        <Pin className="h-3 w-3" />
                        <span>Đã ghim</span>
                      </span>
                    ) : null}
                    {hasDeadline ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          pastDeadline
                            ? 'border border-rose-200 bg-rose-50 text-rose-700'
                            : 'border border-brand-200 bg-brand-50 text-brand-800'
                        }`}
                      >
                        <CalendarClock className="h-3 w-3" />
                        <span>
                          Hạn: {new Date(post.deadline as string).toLocaleString('vi-VN')}
                        </span>
                      </span>
                    ) : null}
                  </div>

                  {mode === 'lecturer' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePin(post)}
                        title={post.isPinned ? 'Bỏ ghim' : 'Ghim bài'}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <Pin className={`h-3.5 w-3.5 ${post.isPinned ? 'text-brand-600' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(post)}
                        title="Sửa bài đăng"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(post)}
                        title="Xóa bài đăng"
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>

                <h4 className="mt-3 text-base font-bold text-slate-900">{post.title}</h4>
                <p className="mt-1 text-xs text-slate-500">
                  Đăng bởi <strong className="text-slate-700">{post.authorName}</strong> ·{' '}
                  {new Date(post.createdAt).toLocaleString('vi-VN')}
                </p>

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {post.content}
                </p>

                {post.attachments && post.attachments.length > 0 ? (
                  <div className="mt-4 space-y-1.5 rounded-xl border border-brand-100 bg-brand-50/40 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
                      <Paperclip className="h-3.5 w-3.5 text-brand-600" />
                      <span>Tài liệu &amp; tệp đính kèm ({post.attachments.length})</span>
                    </p>
                    <ul className="space-y-1.5">
                      {post.attachments.map((att) => {
                        const isExternal = /^https?:\/\//i.test(att.url);
                        const href = resolveApiAssetUrl(att.url);
                        return (
                          <li key={att.id}>
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-xs font-semibold text-brand-700 hover:underline"
                            >
                              {isExternal ? (
                                <Link2 className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span>{att.title || att.fileName}</span>
                              {att.sizeBytes ? (
                                <span className="font-normal text-slate-500">
                                  ({formatBytes(att.sizeBytes)})
                                </span>
                              ) : null}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
