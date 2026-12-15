import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ClassPostType,
  ClassStatus,
  type PublicUser,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { toPublicUser } from '../auth/auth.service';
import { ClassPostsService } from './class-posts.service';

const PDF_MAGIC_BUFFER = Buffer.from([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34,
]);
const OOXML_MAGIC_BUFFER = Buffer.from([
  0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00,
]);

describe('ClassPostsService', () => {
  let persistence: PersistenceRouterService;
  let service: ClassPostsService;
  let adminUser: PublicUser;
  let staffUser: PublicUser;
  let lecturerOwner: PublicUser;
  let lecturerOther: PublicUser;
  let studentEnrolled: PublicUser;
  let studentUnenrolled: PublicUser;
  let openClassId: string;
  let tempUploadDir: string;
  let originalUploadDir: string | undefined;

  beforeEach(async () => {
    originalUploadDir = process.env.UPLOAD_DIR;
    tempUploadDir = mkdtempSync(join(tmpdir(), 'lms-class-posts-test-'));
    process.env.UPLOAD_DIR = tempUploadDir;

    const connService = {
      onModuleInit: jest.fn(),
      onModuleDestroy: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      isConnected: jest.fn().mockReturnValue(false),
      getConnection: jest.fn().mockReturnValue(null),
      getCurrentUri: jest.fn(),
    } as unknown as DatabaseConnectionService;

    persistence = new PersistenceRouterService(connService);
    persistence.onModuleInit();
    service = new ClassPostsService(persistence);

    const now = new Date().toISOString();
    const createUser = async (
      id: string,
      username: string,
      role: UserRole,
      fullName: string,
      studentCode?: string,
    ): Promise<PublicUser> => {
      const entity = await persistence.users.create({
        id,
        username,
        email: `${username}@ctech.edu.vn`,
        passwordHash: 'hash',
        fullName,
        role,
        ...(studentCode ? { studentCode } : {}),
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: now,
        updatedAt: now,
      });
      return toPublicUser(entity);
    };

    adminUser = await createUser('usr-admin', 'admin', UserRole.ADMIN, 'Admin');
    staffUser = await createUser('usr-staff', 'staff', UserRole.ACADEMIC_STAFF, 'Giáo vụ');
    lecturerOwner = await createUser('usr-gv-1', 'gv1', UserRole.LECTURER, 'Giảng viên 1');
    lecturerOther = await createUser('usr-gv-2', 'gv2', UserRole.LECTURER, 'Giảng viên 2');
    studentEnrolled = await createUser('usr-sv-1', 'sv1', UserRole.STUDENT, 'Sinh viên 1', 'SV001');
    studentUnenrolled = await createUser('usr-sv-2', 'sv2', UserRole.STUDENT, 'Sinh viên 2', 'SV002');

    const cls = await persistence.classes.create({
      id: 'cls-forum-1',
      code: 'CLS-FORUM-1',
      name: 'Lớp Diễn Đàn 1',
      courseId: 'crs-1',
      subjectCode: 'IT101',
      termCode: '2026-HK1',
      year: 2026,
      lecturerId: lecturerOwner.id,
      maxStudents: 30,
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });
    openClassId = cls.id;

    await persistence.enrollments.create({
      id: 'enr-1',
      classId: openClassId,
      studentId: studentEnrolled.id,
      enrolledAt: now,
    });
  });

  afterEach(() => {
    if (originalUploadDir === undefined) {
      delete process.env.UPLOAD_DIR;
    } else {
      process.env.UPLOAD_DIR = originalUploadDir;
    }
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  it('lists posts filtered by type and sorted with pinned first then createdAt desc', async () => {
    await persistence.classPosts.create({
      id: 'post-old-unpinned',
      classId: openClassId,
      authorId: lecturerOwner.id,
      authorName: lecturerOwner.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.ANNOUNCEMENT,
      title: 'Thông báo cũ',
      content: 'Nội dung cũ',
      isPinned: false,
      attachments: [],
      createdAt: '2026-01-01T08:00:00.000Z',
      updatedAt: '2026-01-01T08:00:00.000Z',
    });
    await persistence.classPosts.create({
      id: 'post-new-unpinned',
      classId: openClassId,
      authorId: lecturerOwner.id,
      authorName: lecturerOwner.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.TASK,
      title: 'Nhiệm vụ mới',
      content: 'Làm bài tập',
      deadline: '2026-02-01T23:59:00.000Z',
      isPinned: false,
      attachments: [],
      createdAt: '2026-01-03T08:00:00.000Z',
      updatedAt: '2026-01-03T08:00:00.000Z',
    });
    await persistence.classPosts.create({
      id: 'post-old-pinned',
      classId: openClassId,
      authorId: lecturerOwner.id,
      authorName: lecturerOwner.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.ANNOUNCEMENT,
      title: 'Thông báo ghim',
      content: 'Quan trọng',
      isPinned: true,
      attachments: [],
      createdAt: '2026-01-02T08:00:00.000Z',
      updatedAt: '2026-01-02T08:00:00.000Z',
    });

    const allPosts = await service.list(openClassId, studentEnrolled);
    expect(allPosts.map((p) => p.id)).toEqual([
      'post-old-pinned',
      'post-new-unpinned',
      'post-old-unpinned',
    ]);

    const taskPosts = await service.list(
      openClassId,
      staffUser,
      ClassPostType.TASK,
    );
    expect(taskPosts).toHaveLength(1);
    expect(taskPosts[0].id).toBe('post-new-unpinned');
  });

  it('creates post with validated file attachments (.pdf/.pptx) and externalLinks', async () => {
    const pdfFile = {
      originalname: 'Đề cương môn học.pdf',
      mimetype: 'application/pdf',
      size: PDF_MAGIC_BUFFER.length,
      buffer: PDF_MAGIC_BUFFER,
    } as Express.Multer.File;

    const pptxFile = {
      originalname: 'slides-ch1.pptx',
      mimetype:
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      size: OOXML_MAGIC_BUFFER.length,
      buffer: OOXML_MAGIC_BUFFER,
    } as Express.Multer.File;

    const created = await service.create(
      openClassId,
      {
        type: ClassPostType.MATERIAL,
        title: 'Tài liệu tuần 1',
        content: 'Sinh viên đọc slide và link tham khảo.',
        deadline: '2026-12-25T17:00:00.000Z',
        isPinned: 'true',
        externalLinks: JSON.stringify([
          { title: 'Tài liệu MDN', url: 'https://developer.mozilla.org/' },
        ]),
      },
      [pdfFile, pptxFile],
      lecturerOwner,
    );

    expect(created.isPinned).toBe(true);
    expect(created.deadline).toBe('2026-12-25T17:00:00.000Z');
    expect(created.attachments).toHaveLength(3);
    expect(created.attachments[0].url).toMatch(/^\/uploads\/forum\/.+\.pdf$/);
    expect(created.attachments[1].url).toMatch(/^\/uploads\/forum\/.+\.pptx$/);
    expect(created.attachments[2].url).toBe('https://developer.mozilla.org/');

    const storedPdfPath = join(
      tempUploadDir,
      'forum',
      basename(created.attachments[0].url),
    );
    expect(existsSync(storedPdfPath)).toBe(true);
  });

  it('enforces RBAC on list, create, update, and delete', async () => {
    await expect(service.list(openClassId, studentUnenrolled)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.list(openClassId, lecturerOther)).rejects.toThrow(
      ForbiddenException,
    );

    await expect(
      service.create(
        openClassId,
        {
          type: ClassPostType.NOTE,
          title: 'Ghi chú',
          content: 'Không hợp lệ',
        },
        undefined,
        lecturerOther,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.create(
        openClassId,
        {
          type: ClassPostType.NOTE,
          title: 'Ghi chú',
          content: 'Sinh viên không được đăng',
        },
        undefined,
        studentEnrolled,
      ),
    ).rejects.toThrow(ForbiddenException);

    const adminPost = await service.create(
      openClassId,
      {
        type: ClassPostType.ANNOUNCEMENT,
        title: 'Thông báo từ Admin',
        content: 'Nội dung admin',
      },
      undefined,
      adminUser,
    );
    expect(adminPost.authorId).toBe(adminUser.id);

    await expect(
      service.update(
        openClassId,
        adminPost.id,
        { title: 'Sửa trái phép' },
        lecturerOther,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.remove(openClassId, adminPost.id, lecturerOther),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks create, update, and delete when class is closed', async () => {
    const post = await service.create(
      openClassId,
      {
        type: ClassPostType.ANNOUNCEMENT,
        title: 'Trước khi đóng lớp',
        content: 'Nội dung',
      },
      undefined,
      lecturerOwner,
    );

    await persistence.classes.updateById(openClassId, {
      status: ClassStatus.CLOSED,
      closedAt: new Date().toISOString(),
    });

    await expect(
      service.create(
        openClassId,
        {
          type: ClassPostType.NOTE,
          title: 'Đăng sau khi đóng',
          content: 'Blocked',
        },
        undefined,
        lecturerOwner,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.update(openClassId, post.id, { title: 'Sửa' }, lecturerOwner),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.remove(openClassId, post.id, lecturerOwner),
    ).rejects.toThrow(BadRequestException);

    // Reading remains allowed for enrolled student
    const posts = await service.list(openClassId, studentEnrolled);
    expect(posts).toHaveLength(1);
  });

  it('updates post fields and deletes post along with uploaded disk files', async () => {
    const pdfFile = {
      originalname: 'notes.pdf',
      mimetype: 'application/pdf',
      size: PDF_MAGIC_BUFFER.length,
      buffer: PDF_MAGIC_BUFFER,
    } as Express.Multer.File;

    const created = await service.create(
      openClassId,
      {
        type: ClassPostType.TASK,
        title: 'Bài tập 1',
        content: 'Nội dung ban đầu',
        deadline: '2026-12-20T23:59:00.000Z',
        isPinned: false,
      },
      [pdfFile],
      lecturerOwner,
    );

    const filePath = join(
      tempUploadDir,
      'forum',
      basename(created.attachments[0].url),
    );
    expect(existsSync(filePath)).toBe(true);

    const updated = await service.update(
      openClassId,
      created.id,
      {
        type: ClassPostType.NOTE,
        title: 'Ghi chú đã cập nhật',
        content: 'Nội dung mới',
        deadline: null,
        isPinned: true,
      },
      lecturerOwner,
    );
    expect(updated.type).toBe(ClassPostType.NOTE);
    expect(updated.title).toBe('Ghi chú đã cập nhật');
    expect(updated.deadline).toBeNull();
    expect(updated.isPinned).toBe(true);

    const removed = await service.remove(openClassId, created.id, lecturerOwner);
    expect(removed).toEqual({ deleted: true });
    expect(existsSync(filePath)).toBe(false);
    expect(await service.list(openClassId, lecturerOwner)).toHaveLength(0);

    await expect(
      service.update(openClassId, 'missing-post', { title: 'X' }, lecturerOwner),
    ).rejects.toThrow(NotFoundException);
  });
});
