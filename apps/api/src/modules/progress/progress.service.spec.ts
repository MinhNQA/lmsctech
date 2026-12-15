import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  ClassStatus,
  CourseStatus,
  type PublicUser,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { ProgressService } from './progress.service';

describe('ProgressService', () => {
  let persistence: PersistenceRouterService;
  let progressService: ProgressService;
  let enrolledStudent: PublicUser;
  let unenrolledStudent: PublicUser;
  let assignedLecturer: PublicUser;
  let otherLecturer: PublicUser;

  const now = '2026-01-01T00:00:00.000Z';

  beforeEach(async () => {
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
    progressService = new ProgressService(persistence);

    enrolledStudent = {
      id: 'usr-sv-01',
      username: 'sv01',
      email: 'sv01@ctech.edu.vn',
      fullName: 'Sinh viên Một',
      role: UserRole.STUDENT,
      studentCode: 'SV001',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    unenrolledStudent = {
      id: 'usr-sv-02',
      username: 'sv02',
      email: 'sv02@ctech.edu.vn',
      fullName: 'Sinh viên Hai',
      role: UserRole.STUDENT,
      studentCode: 'SV002',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    assignedLecturer = {
      id: 'usr-gv-01',
      username: 'gv01',
      email: 'gv01@ctech.edu.vn',
      fullName: 'Giảng viên Một',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    otherLecturer = {
      id: 'usr-gv-02',
      username: 'gv02',
      email: 'gv02@ctech.edu.vn',
      fullName: 'Giảng viên Hai',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    for (const u of [
      enrolledStudent,
      unenrolledStudent,
      assignedLecturer,
      otherLecturer,
    ]) {
      await persistence.users.create({ ...u, passwordHash: 'hashed' });
    }

    await persistence.courses.create({
      id: 'crs-01',
      code: 'WEB101',
      title: 'Web Programming',
      subjectCode: 'IT101',
      subjectName: 'Web',
      credits: 3,
      status: CourseStatus.PUBLISHED,
      createdAt: now,
      updatedAt: now,
      chapters: [
        {
          id: 'chp-01',
          title: 'Chương 1: Có video',
          order: 1,
          lessons: [
            {
              id: 'les-01',
              title: 'Bài 1',
              order: 1,
              videos: [
                {
                  id: 'vid-01',
                  title: 'Video 1',
                  url: '/uploads/samples/v1.mp4',
                  durationSec: 100,
                  viewCount: 0,
                },
              ],
              materials: [],
            },
          ],
        },
        {
          id: 'chp-02',
          title: 'Chương 2: Không video',
          order: 2,
          lessons: [
            {
              id: 'les-02',
              title: 'Bài 2 (chỉ tài liệu)',
              order: 1,
              videos: [],
              materials: [],
            },
          ],
        },
      ],
    });

    await persistence.classes.create({
      id: 'cls-open',
      code: 'WEB101-01',
      name: 'Lớp Web 01',
      courseId: 'crs-01',
      subjectCode: 'IT101',
      termCode: '2026A',
      lecturerId: assignedLecturer.id,
      maxStudents: 50,
      status: ClassStatus.OPEN,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.classes.create({
      id: 'cls-closed',
      code: 'WEB101-02',
      name: 'Lớp Web 02 (Đã đóng)',
      courseId: 'crs-01',
      subjectCode: 'IT101',
      termCode: '2026A',
      lecturerId: assignedLecturer.id,
      maxStudents: 50,
      status: ClassStatus.CLOSED,
      closedAt: now,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.enrollments.create({
      id: 'enr-01',
      classId: 'cls-open',
      studentId: enrolledStudent.id,
      enrolledAt: now,
    });

    await persistence.enrollments.create({
      id: 'enr-02',
      classId: 'cls-closed',
      studentId: enrolledStudent.id,
      enrolledAt: now,
    });
  });

  it('enforces BR-01 (403 for unenrolled student and unassigned lecturer)', async () => {
    await expect(
      progressService.recordVideoProgress(
        'vid-01',
        {
          classId: 'cls-open',
          courseId: 'crs-01',
          chapterId: 'chp-01',
          intervals: [[0, 50]],
          lastPositionSec: 50,
        },
        unenrolledStudent,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      progressService.getClassLearningView('cls-open', unenrolledStudent),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      progressService.getClassLearningView('cls-open', otherLecturer),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      progressService.getClassStudentProgress('cls-open', otherLecturer),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces BR-25 (blocks progress updates on CLOSED class)', async () => {
    try {
      await progressService.recordVideoProgress(
        'vid-01',
        {
          classId: 'cls-closed',
          courseId: 'crs-01',
          chapterId: 'chp-01',
          intervals: [[0, 60]],
          lastPositionSec: 60,
        },
        enrolledStudent,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        code: 'CLASS_CLOSED',
      });
    }
  });

  it('merges watched intervals (60% -> 80% unlocks chapter), increments viewCount once, and bypasses 0-video chapter (BR-02..04)', async () => {
    // First watch: [0, 60] => 60%, locked
    const first = await progressService.recordVideoProgress(
      'vid-01',
      {
        classId: 'cls-open',
        courseId: 'crs-01',
        chapterId: 'chp-01',
        intervals: [[0, 60]],
        lastPositionSec: 60,
      },
      enrolledStudent,
    );

    expect(first.progress.watchedSec).toBe(60);
    expect(first.progress.percent).toBe(60);
    expect(first.chapterSummary.percent).toBe(60);
    expect(first.chapterSummary.quizUnlocked).toBe(false);

    let course = await persistence.courses.findById('crs-01');
    expect(course?.chapters[0].lessons[0].videos[0].viewCount).toBe(1);

    // Second watch overlapping: [30, 80] => merges to [0, 80] = 80%, unlocked
    const second = await progressService.recordVideoProgress(
      'vid-01',
      {
        classId: 'cls-open',
        courseId: 'crs-01',
        chapterId: 'chp-01',
        intervals: [[30, 80]],
        lastPositionSec: 80,
      },
      enrolledStudent,
    );

    expect(second.progress.watchedIntervals).toEqual([[0, 80]]);
    expect(second.progress.watchedSec).toBe(80);
    expect(second.progress.percent).toBe(80);
    expect(second.chapterSummary.quizUnlocked).toBe(true);
    expect(second.chapterSummary.bypassedNoVideo).toBe(false);

    // viewCount should NOT increment again on subsequent progress updates
    course = await persistence.courses.findById('crs-01');
    expect(course?.chapters[0].lessons[0].videos[0].viewCount).toBe(1);

    // Check getMyProgress & 0-video chapter bypass
    const myProgress = await progressService.getMyProgress(enrolledStudent);
    const openSummary = myProgress.find((s) => s.classId === 'cls-open')!;
    expect(openSummary.overallVideoPercent).toBe(80);
    expect(openSummary.totalChapters).toBe(2);
    expect(openSummary.chaptersUnlocked).toBe(2);
    expect(openSummary.chapters[1].bypassedNoVideo).toBe(true);
    expect(openSummary.chapters[1].quizUnlocked).toBe(true);
    expect(openSummary.chapters[1].percent).toBe(100);

    // Check learning view and lecturer student progress
    const learningView = await progressService.getClassLearningView(
      'cls-open',
      enrolledStudent,
    );
    expect(learningView.overallVideoPercent).toBe(80);
    expect(learningView.completionPercent).toBe(100);
    expect(learningView.classInfo.studentProgressPercent).toBe(100);

    const rows = await progressService.getClassStudentProgress(
      'cls-open',
      assignedLecturer,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      studentId: enrolledStudent.id,
      overallVideoPercent: 80,
      chaptersUnlocked: 2,
      totalChapters: 2,
    });
  });
});
