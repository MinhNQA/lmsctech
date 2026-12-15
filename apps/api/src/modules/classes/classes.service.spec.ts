import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  AttemptStatus,
  ClassStatus,
  CourseStatus,
  MAX_CLASS_SUPPLEMENT_BYTES,
  type PublicUser,
  QuizStatus,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { toPublicUser } from '../auth/auth.service';
import { ClassesService } from './classes.service';

const PDF_MAGIC_BUFFER = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

describe('ClassesService', () => {
  let persistence: PersistenceRouterService;
  let classesService: ClassesService;
  let staffUser: PublicUser;
  let lecturer1: PublicUser;
  let lecturer2: PublicUser;
  let student1: PublicUser;
  let student2: PublicUser;
  let student3: PublicUser;
  let tempUploadDir: string;
  let originalUploadDir: string | undefined;

  beforeEach(async () => {
    originalUploadDir = process.env.UPLOAD_DIR;
    tempUploadDir = mkdtempSync(join(tmpdir(), 'lms-classes-test-'));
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
    classesService = new ClassesService(persistence);

    const now = new Date().toISOString();
    const createUser = async (
      id: string,
      username: string,
      role: UserRole,
      fullName: string,
      studentCode?: string,
      status: UserStatus = UserStatus.ACTIVE,
    ): Promise<PublicUser> => {
      const entity = await persistence.users.create({
        id,
        username,
        email: `${username}@ctech.edu.vn`,
        passwordHash: 'hash',
        fullName,
        role,
        ...(studentCode ? { studentCode } : {}),
        status,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: now,
        updatedAt: now,
      });
      return toPublicUser(entity);
    };

    staffUser = await createUser('usr-staff-1', 'giaovu1', UserRole.ACADEMIC_STAFF, 'Giáo vụ 1');
    lecturer1 = await createUser('usr-gv-1', 'gv1', UserRole.LECTURER, 'Giảng viên Một');
    lecturer2 = await createUser('usr-gv-2', 'gv2', UserRole.LECTURER, 'Giảng viên Hai');
    student1 = await createUser('usr-sv-1', 'sv1', UserRole.STUDENT, 'Sinh viên Một', 'SV001');
    student2 = await createUser('usr-sv-2', 'sv2', UserRole.STUDENT, 'Sinh viên Hai', 'SV002');
    student3 = await createUser('usr-sv-3', 'sv3', UserRole.STUDENT, 'Sinh viên Ba', 'SV003');

    await persistence.courses.create({
      id: 'crs-1',
      code: 'IT101',
      title: 'Nhập môn Lập trình',
      subjectCode: 'IT101',
      subjectName: 'Tin học cơ sở',
      credits: 3,
      status: CourseStatus.PUBLISHED,
      chapters: [
        {
          id: 'ch-1',
          title: 'Chương 1',
          order: 1,
          lessons: [
            {
              id: 'les-1',
              title: 'Bài 1',
              order: 1,
              videos: [
                {
                  id: 'vid-1',
                  title: 'Video 1',
                  url: '/videos/v1.mp4',
                  durationSec: 100,
                  viewCount: 0,
                },
              ],
              materials: [],
            },
          ],
        },
      ],
      createdAt: now,
      updatedAt: now,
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

  it('enforces BR-01 role scoping on list & getById and enriches studentProgressPercent', async () => {
    const class1 = await classesService.create({
      code: 'CLS-01',
      name: 'Lớp IT101 - Nhóm 1',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 30,
    });
    const class2 = await classesService.create({
      code: 'CLS-02',
      name: 'Lớp IT101 - Nhóm 2',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer2.id,
      maxStudents: 30,
    });

    await classesService.enrollStudent(class1.id, { studentCode: 'sv001' });
    await persistence.videoProgress.create({
      id: 'vp-1',
      studentId: student1.id,
      classId: class1.id,
      courseId: 'crs-1',
      chapterId: 'ch-1',
      videoId: 'vid-1',
      durationSec: 100,
      watchedIntervals: [[0, 60]],
      watchedSec: 60,
      percent: 60,
      lastPositionSec: 60,
      updatedAt: new Date().toISOString(),
    });

    const staffList = await classesService.list(staffUser);
    expect(staffList).toHaveLength(2);

    const gv1List = await classesService.list(lecturer1);
    expect(gv1List).toHaveLength(1);
    expect(gv1List[0].id).toBe(class1.id);

    const sv1List = await classesService.list(student1);
    expect(sv1List).toHaveLength(1);
    expect(sv1List[0].id).toBe(class1.id);
    expect(sv1List[0].year).toBe(2026);
    expect(sv1List[0].studentProgressPercent).toBe(75);

    await expect(classesService.getById(class2.id, lecturer1)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(classesService.getById(class2.id, student1)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('enforces BR-05 500MB supplement quota and supports upload & delete', async () => {
    const cls = await classesService.create({
      code: 'CLS-MAT',
      name: 'Lớp Tài Liệu',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 20,
    });

    // Simulate 500MB - 5 bytes already used
    await persistence.classes.updateById(cls.id, {
      supplementaryUsedBytes: MAX_CLASS_SUPPLEMENT_BYTES - 5,
    });

    const mockPdfFile = {
      originalname: 'slides.pdf',
      mimetype: 'application/pdf',
      size: PDF_MAGIC_BUFFER.length,
      buffer: PDF_MAGIC_BUFFER,
    } as Express.Multer.File;

    await expect(
      classesService.uploadMaterial(
        cls.id,
        mockPdfFile,
        'Slide bài giảng',
        'ch-1',
        lecturer1,
      ),
    ).rejects.toThrow(PayloadTooLargeException);

    // Reset used bytes to 0 and upload successfully
    await persistence.classes.updateById(cls.id, {
      supplementaryUsedBytes: 0,
    });

    const afterUpload = await classesService.uploadMaterial(
      cls.id,
      mockPdfFile,
      'Slide chương 1',
      'ch-1',
      lecturer1,
    );
    expect(afterUpload.materials).toHaveLength(1);
    expect(afterUpload.usedBytes).toBe(PDF_MAGIC_BUFFER.length);
    expect(afterUpload.remainingBytes).toBe(
      MAX_CLASS_SUPPLEMENT_BYTES - PDF_MAGIC_BUFFER.length,
    );

    const afterDelete = await classesService.deleteMaterial(
      cls.id,
      afterUpload.materials[0].id,
      lecturer1,
    );
    expect(afterDelete.materials).toHaveLength(0);
    expect(afterDelete.usedBytes).toBe(0);
  });

  it('enforces BR-25 closed class blocks mutations', async () => {
    const cls = await classesService.create({
      code: 'CLS-CLOSED',
      name: 'Lớp Đã Đóng',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 10,
    });
    await classesService.enrollStudent(cls.id, { studentId: student1.id });

    await persistence.classes.updateById(cls.id, {
      status: ClassStatus.CLOSED,
      closedAt: new Date().toISOString(),
    });

    await expect(
      classesService.update(cls.id, { name: 'Tên mới' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      classesService.enrollStudent(cls.id, { studentId: student2.id }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      classesService.removeEnrollment(cls.id, student1.id),
    ).rejects.toThrow(BadRequestException);

    await expect(
      classesService.enrollImport(cls.id, {
        rows: [{ studentCode: 'SV002' }],
        dryRun: true,
      }),
    ).rejects.toThrow(BadRequestException);

    const mockPdfFile = {
      originalname: 'doc.pdf',
      mimetype: 'application/pdf',
      size: PDF_MAGIC_BUFFER.length,
      buffer: PDF_MAGIC_BUFFER,
    } as Express.Multer.File;

    await expect(
      classesService.uploadMaterial(cls.id, mockPdfFile, 'Doc', undefined, lecturer1),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces BR-27 capacity limit on single enroll and enroll-import dryRun + overflow', async () => {
    const cls = await classesService.create({
      code: 'CLS-CAP',
      name: 'Lớp Giới Hạn',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 2,
    });

    await classesService.enrollStudent(cls.id, { studentCode: 'SV001' });

    // Only 1 slot remaining; importing 2 valid students should mark the 2nd as capacity overflow
    const dryOverflow = await classesService.enrollImport(cls.id, {
      dryRun: false,
      rows: [
        { rowNumber: 1, studentCode: 'SV002' },
        { rowNumber: 2, studentCode: 'SV003' },
      ],
    });
    expect(dryOverflow.errorCount).toBe(1);
    expect(dryOverflow.enrolledCount).toBe(0);
    expect(dryOverflow.rows[0].valid).toBe(true);
    expect(dryOverflow.rows[1].valid).toBe(false);
    expect(dryOverflow.rows[1].errors).toContain('Vượt sĩ số tối đa của lớp');

    // Dry-run with 1 valid student -> 0 writes
    const dryValid = await classesService.enrollImport(cls.id, {
      dryRun: true,
      rows: [{ rowNumber: 1, studentCode: 'SV002' }],
    });
    expect(dryValid.dryRun).toBe(true);
    expect(dryValid.errorCount).toBe(0);
    expect(dryValid.enrolledCount).toBe(0);

    // Commit 1 valid student -> succeeds and reaches capacity 2/2
    const commitValid = await classesService.enrollImport(cls.id, {
      dryRun: false,
      rows: [{ rowNumber: 1, studentCode: 'SV002' }],
    });
    expect(commitValid.errorCount).toBe(0);
    expect(commitValid.enrolledCount).toBe(1);
    expect(commitValid.currentEnrolled).toBe(2);

    // Further single enroll is rejected with capacity exceeded
    await expect(
      classesService.enrollStudent(cls.id, { studentCode: 'SV003' }),
    ).rejects.toThrow(BadRequestException);

    // Duplicate enroll attempt is rejected
    await expect(
      classesService.enrollStudent(cls.id, { studentCode: 'SV001' }),
    ).rejects.toThrow(ConflictException);

    // Shrinking maxStudents below currentEnrolled is blocked
    await expect(
      classesService.update(cls.id, { maxStudents: 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('derives year from termCode on create/update and filters list by year, status, and search', async () => {
    const class2025 = await classesService.create({
      code: 'CLS-2025',
      name: 'Lớp Java Cơ Bản',
      courseId: 'crs-1',
      termCode: '2025-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 30,
    });
    expect(class2025.year).toBe(2025);

    const class2026Explicit = await classesService.create({
      code: 'CLS-2026',
      name: 'Lớp CTDL',
      courseId: 'crs-1',
      termCode: 'HK2-SPECIAL',
      year: 2026,
      lecturerId: lecturer2.id,
      maxStudents: 30,
    });
    expect(class2026Explicit.year).toBe(2026);

    const updatedTerm = await classesService.update(class2025.id, {
      termCode: '2027-HK1',
    });
    expect(updatedTerm.termCode).toBe('2027-HK1');
    expect(updatedTerm.year).toBe(2027);

    await persistence.classes.updateById(class2026Explicit.id, {
      status: ClassStatus.CLOSED,
      closedAt: new Date().toISOString(),
    });

    const filtered2027Open = await classesService.list(
      staffUser,
      'java',
      undefined,
      ClassStatus.OPEN,
      2027,
    );
    expect(filtered2027Open).toHaveLength(1);
    expect(filtered2027Open[0].id).toBe(class2025.id);

    const filteredByShortCode = await classesService.list(
      staffUser,
      'cls-2026',
      undefined,
      ClassStatus.CLOSED,
      2026,
    );
    expect(filteredByShortCode).toHaveLength(1);
    expect(filteredByShortCode[0].id).toBe(class2026Explicit.id);
  });

  it('returns sorted descending distinct years in listAvailableYears scoped by role', async () => {
    const c2024 = await classesService.create({
      code: 'CLS-Y24',
      name: 'Lớp 2024',
      courseId: 'crs-1',
      termCode: '2024-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 25,
    });
    await classesService.create({
      code: 'CLS-Y26',
      name: 'Lớp 2026',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 25,
    });
    await classesService.create({
      code: 'CLS-Y25',
      name: 'Lớp 2025',
      courseId: 'crs-1',
      termCode: '2025-HK2',
      lecturerId: lecturer2.id,
      maxStudents: 25,
    });

    await classesService.enrollStudent(c2024.id, { studentId: student1.id });

    expect(await classesService.listAvailableYears(staffUser)).toEqual([2026, 2025, 2024]);
    expect(await classesService.listAvailableYears(lecturer1)).toEqual([2026, 2024]);
    expect(await classesService.listAvailableYears(student1)).toEqual([2024]);
    expect(await classesService.listAvailableYears(student2)).toEqual([]);
  });

  it('computes studentProgressPercent using both 80% video gate and published quizzes', async () => {
    const cls = await classesService.create({
      code: 'CLS-COMP',
      name: 'Lớp Hoàn Thành',
      courseId: 'crs-1',
      termCode: '2026-HK1',
      lecturerId: lecturer1.id,
      maxStudents: 20,
    });
    await classesService.enrollStudent(cls.id, { studentId: student1.id });

    const now = new Date().toISOString();
    await persistence.videoProgress.create({
      id: 'vp-comp-1',
      studentId: student1.id,
      classId: cls.id,
      courseId: 'crs-1',
      chapterId: 'ch-1',
      videoId: 'vid-1',
      durationSec: 100,
      watchedIntervals: [[0, 80]],
      watchedSec: 80,
      percent: 80,
      lastPositionSec: 80,
      updatedAt: now,
    });

    await persistence.quizzes.create({
      id: 'qz-pub-1',
      classId: cls.id,
      chapterId: 'ch-1',
      title: 'Quiz 1',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: now,
      closeAt: now,
      maxAttempts: 3,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_SUBMIT',
      extraAttemptGrants: [],
      questions: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.quizzes.create({
      id: 'qz-draft-1',
      classId: cls.id,
      chapterId: 'ch-1',
      title: 'Draft Quiz',
      status: QuizStatus.DRAFT,
      durationMin: 15,
      openAt: now,
      closeAt: now,
      maxAttempts: 3,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_SUBMIT',
      extraAttemptGrants: [],
      questions: [],
      createdAt: now,
      updatedAt: now,
    });

    // Video >= 80% (1 unit) + 1 published quiz not passed (0 unit) => 50%
    const beforePass = await classesService.getById(cls.id, student1);
    expect(beforePass.studentProgressPercent).toBe(50);

    await persistence.quizAttempts.create({
      id: 'qa-1',
      quizId: 'qz-pub-1',
      classId: cls.id,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: now,
      serverEndsAt: now,
      submittedAt: now,
      answers: [],
      score: 7.5,
      updatedAt: now,
    });

    // Video >= 80% (1 unit) + 1 published quiz passed (> 5) (1 unit) => 100%
    const afterPass = await classesService.getById(cls.id, student1);
    expect(afterPass.studentProgressPercent).toBe(100);
  });
});
