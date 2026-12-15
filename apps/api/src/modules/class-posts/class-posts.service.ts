import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  ALLOWED_FORUM_ATTACHMENT_EXTENSIONS,
  ALLOWED_SUBMISSION_EXTENSIONS,
  type ClassEntity,
  type ClassPostAttachment,
  type ClassPostEntity,
  type ClassPostExternalLinkDto,
  ClassPostType,
  ClassStatus,
  type CreateClassPostRequestDto,
  MAX_SUBMISSION_BYTES,
  type PublicUser,
  type UpdateClassPostRequestDto,
  UserRole,
} from '@lms/shared';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { resolveUploadRoot } from '../../common/storage/upload-dir.util';
import {
  type FileValidationResult,
  validateSubmissionFile,
  validateSupplementFile,
} from '../../common/utils/file-validation.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';

export interface CreateClassPostInput
  extends Omit<CreateClassPostRequestDto, 'isPinned' | 'externalLinks'> {
  isPinned?: boolean | string;
  externalLinks?: ClassPostExternalLinkDto[] | string;
}

export interface UpdateClassPostInput
  extends Omit<UpdateClassPostRequestDto, 'isPinned'> {
  isPinned?: boolean | string;
}

const MAX_FORUM_ATTACHMENTS = 5;

@Injectable()
export class ClassPostsService {
  constructor(private readonly persistence: PersistenceRouterService) {}

  private getForumDir(): string {
    return resolve(resolveUploadRoot(), 'forum');
  }

  private buildSafeFilename(originalName: string, extension: string): string {
    const rawBase = basename(originalName, extname(originalName));
    const safeBase =
      rawBase
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'attachment';
    return `${Date.now()}-${randomUUID().slice(0, 8)}-${safeBase}${extension}`;
  }

  private async findClassOrThrow(classId: string): Promise<ClassEntity> {
    const cls = await this.persistence.classes.findById(classId);
    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }
    return cls;
  }

  private async findPostInClassOrThrow(
    classId: string,
    postId: string,
  ): Promise<ClassPostEntity> {
    const post = await this.persistence.classPosts.findById(postId);
    if (!post || post.classId !== classId) {
      throw new NotFoundException({
        code: 'CLASS_POST_NOT_FOUND',
        message: 'Không tìm thấy bài đăng trong lớp học.',
      });
    }
    return post;
  }

  private assertClassOpen(cls: ClassEntity): void {
    if (cls.status !== ClassStatus.OPEN) {
      throw new BadRequestException({
        code: 'CLASS_CLOSED',
        message: 'Lớp học đã đóng, không thể thay đổi dữ liệu.',
      });
    }
  }

  private assertLecturerOrAdminOwner(cls: ClassEntity, user: PublicUser): void {
    if (user.role === UserRole.ADMIN) {
      return;
    }
    if (user.role === UserRole.LECTURER && cls.lecturerId === user.id) {
      return;
    }
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Chỉ giảng viên phụ trách lớp hoặc Admin mới có quyền thao tác.',
    });
  }

  private async assertForumReadable(
    cls: ClassEntity,
    user: PublicUser,
  ): Promise<void> {
    if (user.role === UserRole.ADMIN || user.role === UserRole.ACADEMIC_STAFF) {
      return;
    }
    if (user.role === UserRole.LECTURER) {
      if (cls.lecturerId !== user.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Bạn không phải giảng viên phụ trách lớp học này.',
        });
      }
      return;
    }
    if (user.role === UserRole.STUDENT) {
      const enrollment = await this.persistence.enrollments.findOne(
        (e) => e.classId === cls.id && e.studentId === user.id,
      );
      if (!enrollment) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Bạn chưa được ghi danh vào lớp học này.',
        });
      }
      return;
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền truy cập diễn đàn lớp học này.',
    });
  }

  private parseBooleanFlag(
    value: boolean | string | undefined,
  ): boolean | undefined {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') {
      return true;
    }
    if (normalized === 'false' || normalized === '0') {
      return false;
    }
    throw new BadRequestException({
      code: 'INVALID_BOOLEAN',
      message: 'Giá trị isPinned không hợp lệ.',
    });
  }

  private parseDeadline(value: string | null | undefined): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const timestamp = Date.parse(trimmed);
    if (Number.isNaN(timestamp)) {
      throw new BadRequestException({
        code: 'INVALID_DEADLINE',
        message: 'Hạn chót (deadline) không đúng định dạng ngày giờ ISO.',
      });
    }
    return new Date(timestamp).toISOString();
  }

  private parseExternalLinks(
    raw: ClassPostExternalLinkDto[] | string | undefined,
  ): ClassPostExternalLinkDto[] {
    if (raw === undefined || raw === null || raw === '') {
      return [];
    }
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new BadRequestException({
          code: 'INVALID_EXTERNAL_LINKS',
          message: 'Danh sách liên kết ngoài không đúng định dạng JSON.',
        });
      }
    }
    if (!Array.isArray(parsed)) {
      throw new BadRequestException({
        code: 'INVALID_EXTERNAL_LINKS',
        message: 'Danh sách liên kết ngoài phải là một mảng.',
      });
    }

    const result: ClassPostExternalLinkDto[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException({
          code: 'INVALID_EXTERNAL_LINKS',
          message: 'Mỗi liên kết ngoài phải là một đối tượng { title, url }.',
        });
      }
      const title =
        typeof (item as { title?: unknown }).title === 'string'
          ? (item as { title: string }).title.trim()
          : '';
      const url =
        typeof (item as { url?: unknown }).url === 'string'
          ? (item as { url: string }).url.trim()
          : '';
      if (!title || !url) {
        throw new BadRequestException({
          code: 'INVALID_EXTERNAL_LINKS',
          message: 'Liên kết ngoài phải có đầy đủ tiêu đề và URL.',
        });
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new BadRequestException({
          code: 'INVALID_EXTERNAL_LINK_URL',
          message: `URL liên kết "${url}" không hợp lệ.`,
        });
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new BadRequestException({
          code: 'INVALID_EXTERNAL_LINK_URL',
          message: 'URL liên kết chỉ hỗ trợ giao thức http hoặc https.',
        });
      }
      result.push({ title, url: parsedUrl.toString() });
    }
    return result;
  }

  private validateForumFile(file: Express.Multer.File): FileValidationResult {
    if (!file || !file.originalname) {
      throw new BadRequestException({
        code: 'INVALID_FILE',
        message: 'Thiếu thông tin tệp tải lên.',
      });
    }
    if (file.size <= 0 || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'Tệp tải lên không được rỗng.',
      });
    }
    if (file.size > MAX_SUBMISSION_BYTES) {
      throw new PayloadTooLargeException({
        code: 'FILE_TOO_LARGE',
        message: 'Dung lượng tệp vượt quá giới hạn tối đa 50MB.',
      });
    }

    const extension = extname(file.originalname).toLowerCase();
    if (
      !(ALLOWED_FORUM_ATTACHMENT_EXTENSIONS as readonly string[]).includes(
        extension,
      )
    ) {
      throw new BadRequestException({
        code: 'INVALID_FILE_EXTENSION',
        message: `Định dạng tệp "${extension || 'không xác định'}" không được hỗ trợ. Chỉ chấp nhận: ${ALLOWED_FORUM_ATTACHMENT_EXTENSIONS.join(', ')}.`,
      });
    }

    const input = {
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      buffer: file.buffer,
    };

    if ((ALLOWED_SUBMISSION_EXTENSIONS as readonly string[]).includes(extension)) {
      return validateSubmissionFile(input);
    }

    return validateSupplementFile(input);
  }

  async list(
    classId: string,
    user: PublicUser,
    type?: ClassPostType,
  ): Promise<ClassPostEntity[]> {
    const cls = await this.findClassOrThrow(classId);
    await this.assertForumReadable(cls, user);

    if (type !== undefined && !Object.values(ClassPostType).includes(type)) {
      throw new BadRequestException({
        code: 'INVALID_POST_TYPE',
        message: 'Loại bài đăng không hợp lệ.',
      });
    }

    const posts = await this.persistence.classPosts.findMany((post) => {
      if (post.classId !== classId) {
        return false;
      }
      if (type && post.type !== type) {
        return false;
      }
      return true;
    });

    return posts.sort((a, b) => {
      const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      if (pinDiff !== 0) {
        return pinDiff;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  async create(
    classId: string,
    dto: CreateClassPostInput,
    files: Express.Multer.File[] | undefined,
    user: PublicUser,
  ): Promise<ClassPostEntity> {
    const cls = await this.findClassOrThrow(classId);
    this.assertClassOpen(cls);
    this.assertLecturerOrAdminOwner(cls, user);

    if (!Object.values(ClassPostType).includes(dto.type)) {
      throw new BadRequestException({
        code: 'INVALID_POST_TYPE',
        message: 'Loại bài đăng không hợp lệ.',
      });
    }

    const title = (dto.title ?? '').trim();
    const content = (dto.content ?? '').trim();
    if (!title || !content) {
      throw new BadRequestException({
        code: 'INVALID_POST_DATA',
        message: 'Tiêu đề và nội dung bài đăng không được để trống.',
      });
    }

    const uploadedFiles = files ?? [];
    if (uploadedFiles.length > MAX_FORUM_ATTACHMENTS) {
      throw new BadRequestException({
        code: 'TOO_MANY_FILES',
        message: `Chỉ được đính kèm tối đa ${MAX_FORUM_ATTACHMENTS} tệp mỗi bài đăng.`,
      });
    }

    const deadline = this.parseDeadline(dto.deadline);
    const isPinned = this.parseBooleanFlag(dto.isPinned) ?? false;
    const externalLinks = this.parseExternalLinks(dto.externalLinks);

    const validatedFiles = uploadedFiles.map((file) => ({
      file,
      validated: this.validateForumFile(file),
    }));

    const now = new Date().toISOString();
    const attachments: ClassPostAttachment[] = [];

    if (validatedFiles.length > 0) {
      const forumDir = this.getForumDir();
      await mkdir(forumDir, { recursive: true });

      for (const { file, validated } of validatedFiles) {
        const safeName = this.buildSafeFilename(
          file.originalname,
          validated.extension,
        );
        const diskPath = resolve(forumDir, safeName);
        await writeFile(diskPath, file.buffer);

        attachments.push({
          id: `att-${randomUUID()}`,
          title: file.originalname,
          fileName: file.originalname,
          url: `/uploads/forum/${safeName}`,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
          uploadedAt: now,
        });
      }
    }

    for (const link of externalLinks) {
      attachments.push({
        id: `lnk-${randomUUID()}`,
        title: link.title,
        fileName: link.title,
        url: link.url,
        mimeType: 'text/uri-list',
        uploadedAt: now,
      });
    }

    const entity: ClassPostEntity = {
      id: `post-${randomUUID()}`,
      classId: cls.id,
      authorId: user.id,
      authorName: user.fullName,
      authorRole: user.role,
      type: dto.type,
      title,
      content,
      deadline,
      isPinned,
      attachments,
      createdAt: now,
      updatedAt: now,
    };

    return this.persistence.classPosts.create(entity);
  }

  async update(
    classId: string,
    postId: string,
    dto: UpdateClassPostInput,
    user: PublicUser,
  ): Promise<ClassPostEntity> {
    const cls = await this.findClassOrThrow(classId);
    this.assertClassOpen(cls);
    this.assertLecturerOrAdminOwner(cls, user);
    await this.findPostInClassOrThrow(classId, postId);

    const patch: Partial<ClassPostEntity> = {
      updatedAt: new Date().toISOString(),
    };

    if (dto.type !== undefined) {
      if (!Object.values(ClassPostType).includes(dto.type)) {
        throw new BadRequestException({
          code: 'INVALID_POST_TYPE',
          message: 'Loại bài đăng không hợp lệ.',
        });
      }
      patch.type = dto.type;
    }

    if (dto.title !== undefined) {
      const trimmedTitle = dto.title.trim();
      if (!trimmedTitle) {
        throw new BadRequestException({
          code: 'INVALID_POST_TITLE',
          message: 'Tiêu đề bài đăng không được để trống.',
        });
      }
      patch.title = trimmedTitle;
    }

    if (dto.content !== undefined) {
      const trimmedContent = dto.content.trim();
      if (!trimmedContent) {
        throw new BadRequestException({
          code: 'INVALID_POST_CONTENT',
          message: 'Nội dung bài đăng không được để trống.',
        });
      }
      patch.content = trimmedContent;
    }

    if (dto.deadline !== undefined) {
      patch.deadline = this.parseDeadline(dto.deadline);
    }

    if (dto.isPinned !== undefined) {
      patch.isPinned = this.parseBooleanFlag(dto.isPinned) ?? false;
    }

    const updated = await this.persistence.classPosts.updateById(postId, patch);
    if (!updated) {
      throw new NotFoundException({
        code: 'CLASS_POST_NOT_FOUND',
        message: 'Không tìm thấy bài đăng trong lớp học.',
      });
    }
    return updated;
  }

  async remove(
    classId: string,
    postId: string,
    user: PublicUser,
  ): Promise<{ deleted: true }> {
    const cls = await this.findClassOrThrow(classId);
    this.assertClassOpen(cls);
    this.assertLecturerOrAdminOwner(cls, user);
    const post = await this.findPostInClassOrThrow(classId, postId);

    for (const attachment of post.attachments ?? []) {
      if (attachment.url && attachment.url.startsWith('/uploads/forum/')) {
        const filename = basename(attachment.url);
        if (filename) {
          const diskPath = resolve(this.getForumDir(), filename);
          await unlink(diskPath).catch(() => undefined);
        }
      }
    }

    await this.persistence.classPosts.deleteById(post.id);
    return { deleted: true };
  }
}
