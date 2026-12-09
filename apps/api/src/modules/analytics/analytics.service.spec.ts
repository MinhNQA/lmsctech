import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  AttemptStatus,
  AuditAction,
  ClassStatus,
  CourseStatus,
  type PublicUser,
  QuizStatus,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from '@lms/shared';
import * as ExcelJS from 'exceljs';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.service';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let persistence: PersistenceRouterService;
  let auditService: AuditService;
  let analyticsService: AnalyticsService;

  let adminUser: PublicUser;
  let staffUser: PublicUser;
  let lecturerUser: PublicUser;
  let otherLecturerUser: PublicUser;
  let student1: PublicUser;
  let student2: PublicUser;

  const classId = 'cls-01';
  const courseId = 'crs-01';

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
    auditService = new AuditService(persistence);
    analyticsService = new AnalyticsService(persistence, auditService);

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
    staffUser = await createUser(
      'usr-staff',
      'giaovu',
      UserRole.ACADEMIC_STAFF,
      'NV Giáo vụ',
    );
    lecturerUser = await createUser(
      'usr-gv-1',
      'gv.an',
      UserRole.LECTURER,
      'GV Nguyễn An',
    );
    otherLecturerUser = await createUser(
      'usr-gv-2',
      'gv.binh',
      UserRole.LECTURER,
      'GV Trần Bình',
    );
    student1 = await createUser(
      'usr-sv-1',
      'sv.01',
      UserRole.STUDENT,
      'Nguyễn Văn Một',
      'SV001',
    );
    student2 = await createUser(
      'usr-sv-2',
      'sv.02',
      UserRole.STUDENT,
      'Trần Thị Hai',
      'SV002',
    );

    await persistence.courses.create({
      id: courseId,
      code: 'IT101',
      title: 'Lập trình Web',
      subjectCode: 'IT',
      subjectName: 'Công nghệ thông tin',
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
                  url: '/vid-1.mp4',
                  durationSec: 100,
                  viewCount: 0,
                },
              ],
              materials: [],
            },
          ],
        },
        {
          id: 'ch-2',
          title: 'Chương 2',
          order: 2,
          lessons: [
            {
              id: 'les-2',
              title: 'Bài 2',
              order: 1,
              videos: [
                {
                  id: 'vid-2',
                  title: 'Video 2',
                  url: '/vid-2.mp4',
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

    await persistence.classes.create({
      id: classId,
      code: 'IT101-01',
      name: 'Web K24',
      courseId,
      subjectCode: 'IT',
      termCode: '2026-1',
      lecturerId: lecturerUser.id,
      maxStudents: 40,
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.enrollments.create({
      id: 'enr-1',
      classId,
      studentId: student1.id,
      enrolledAt: now,
    });
    await persistence.enrollments.create({
      id: 'enr-2',
      classId,
      studentId: student2.id,
      enrolledAt: now,
    });
  });

  it('computes UC14 student dashboard with video progress, BR-09 best quiz score, BR-22 masking, pending items, and BR-26 disclaimer', async () => {
    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const futureIso = new Date(nowMs + 86_400_000).toISOString();

    await persistence.videoProgress.create({
      id: 'vpr-1',
      studentId: student1.id,
      classId,
      courseId,
      chapterId: 'ch-1',
      videoId: 'vid-1',
      durationSec: 100,
      watchedIntervals: [[0, 90]],
      watchedSec: 90,
      percent: 90,
      lastPositionSec: 90,
      updatedAt: pastIso,
    });

    // Quiz 1: published, 2 attempts (6 and 9 -> bestScore = 9)
    await persistence.quizzes.create({
      id: 'qz-1',
      classId,
      chapterId: 'ch-1',
      title: 'Quiz Chương 1',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastIso,
      closeAt: futureIso,
      maxAttempts: 2,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_SUBMIT',
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-1',
      quizId: 'qz-1',
      classId,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastIso,
      serverEndsAt: futureIso,
      submittedAt: pastIso,
      score: 6,
      answers: [],
      updatedAt: pastIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-2',
      quizId: 'qz-1',
      classId,
      studentId: student1.id,
      attemptNo: 2,
      status: AttemptStatus.DA_NOP,
      startedAt: pastIso,
      serverEndsAt: futureIso,
      submittedAt: pastIso,
      score: 9,
      answers: [],
      updatedAt: pastIso,
    });

    // Quiz 2: published, open, 0 attempts -> pending
    await persistence.quizzes.create({
      id: 'qz-2',
      classId,
      chapterId: 'ch-2',
      title: 'Quiz Chương 2',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastIso,
      closeAt: futureIso,
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_CLOSE',
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });

    // Assignment 1: graded & published (score 7)
    await persistence.assignments.create({
      id: 'asg-1',
      classId,
      title: 'Bài tập 1',
      description: 'Lab 1',
      attachments: [],
      openAt: pastIso,
      deadline: futureIso,
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.submissions.create({
      id: 'sub-1',
      assignmentId: 'asg-1',
      classId,
      studentId: student1.id,
      submittedAt: pastIso,
      status: SubmissionStatus.DA_CO_DIEM,
      score: 7,
      isAbsent: false,
      isPublished: true,
      publishedEditCount: 0,
      gradeHistory: [],
      updatedAt: pastIso,
    });

    // Assignment 2: graded but UNPUBLISHED (must be masked per BR-22 & excluded from provisionalAverage)
    await persistence.assignments.create({
      id: 'asg-2',
      classId,
      title: 'Bài tập 2',
      description: 'Lab 2',
      attachments: [],
      openAt: pastIso,
      deadline: futureIso,
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.submissions.create({
      id: 'sub-2',
      assignmentId: 'asg-2',
      classId,
      studentId: student1.id,
      submittedAt: pastIso,
      status: SubmissionStatus.DA_NOP,
      score: 2,
      isAbsent: true,
      isPublished: false,
      publishedEditCount: 0,
      gradeHistory: [],
      updatedAt: pastIso,
    });

    // Assignment 3: open & not submitted -> pending
    await persistence.assignments.create({
      id: 'asg-3',
      classId,
      title: 'Bài tập 3',
      description: 'Lab 3',
      attachments: [],
      openAt: pastIso,
      deadline: futureIso,
      createdAt: pastIso,
      updatedAt: pastIso,
    });

    const dashboard = await analyticsService.getStudentDashboard(student1);
    expect(dashboard.totalClasses).toBe(1);
    expect(dashboard.averageVideoPercent).toBe(45);
    expect(dashboard.totalPendingItems).toBe(2);
    expect(dashboard.overallProvisionalAverage).toBe(8); // (9 + 7) / 2
    expect(dashboard.disclaimer).toBe(
      'Điểm trung bình tạm tính không phải điểm học phần chính thức.',
    );

    const courseDash = dashboard.courses[0];
    expect(courseDash.isOfficial).toBe(false);
    expect(courseDash.chapters[0].percent).toBe(90);
    expect(courseDash.chapters[0].quizUnlocked).toBe(true);
    expect(courseDash.chapters[1].percent).toBe(0);
    expect(courseDash.chapters[1].quizUnlocked).toBe(false);
    expect(courseDash.quizzes.find((q) => q.quizId === 'qz-1')?.bestScore).toBe(
      9,
    );

    const maskedAsg = courseDash.assignments.find(
      (a) => a.assignmentId === 'asg-2',
    );
    expect(maskedAsg?.isPublished).toBe(false);
    expect(maskedAsg?.score).toBeNull();
    expect(maskedAsg?.isAbsent).toBe(false);

    expect(courseDash.pendingItems.map((p) => p.id).sort()).toEqual([
      'asg-3',
      'qz-2',
    ]);
  });

  it('computes UC15 class monitor metrics and enforces BR-01 ownership', async () => {
    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const futureIso = new Date(nowMs + 86_400_000).toISOString();

    await expect(
      analyticsService.getClassMonitor(classId, otherLecturerUser),
    ).rejects.toThrow(ForbiddenException);

    await persistence.quizzes.create({
      id: 'qz-1',
      classId,
      chapterId: 'ch-1',
      title: 'Quiz 1',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastIso,
      closeAt: futureIso,
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_CLOSE',
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-s1',
      quizId: 'qz-1',
      classId,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastIso,
      serverEndsAt: futureIso,
      submittedAt: pastIso,
      score: 9,
      answers: [],
      updatedAt: pastIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-s2',
      quizId: 'qz-1',
      classId,
      studentId: student2.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastIso,
      serverEndsAt: futureIso,
      submittedAt: pastIso,
      score: 6,
      answers: [],
      updatedAt: pastIso,
    });

    const monitor = await analyticsService.getClassMonitor(
      classId,
      lecturerUser,
    );
    expect(monitor.totalStudents).toBe(2);
    expect(monitor.averageProvisionalScore).toBe(7.5);
    expect(monitor.scoreDistribution).toEqual([
      { label: '0–4', min: 0, max: 4, count: 0 },
      { label: '4–5.5', min: 4, max: 5.5, count: 0 },
      { label: '5.5–7', min: 5.5, max: 7, count: 1 },
      { label: '7–8.5', min: 7, max: 8.5, count: 0 },
      { label: '8.5–10', min: 8.5, max: 10, count: 1 },
    ]);

    const adminMonitor = await analyticsService.getClassMonitor(
      classId,
      adminUser,
    );
    expect(adminMonitor.totalStudents).toBe(2);
  });

  it('enforces UC16/BR-24 closure blockers, auto-resolves expired quizzes, closes class once (BR-25, BR-30), and exports .xlsx', async () => {
    const nowMs = Date.now();
    const pastOpenIso = new Date(nowMs - 7200_000).toISOString();
    const pastCloseIso = new Date(nowMs - 3600_000).toISOString();
    const futureCloseIso = new Date(nowMs + 86_400_000).toISOString();

    // Closed quiz: student1 has 8, student2 has 0 attempts -> auto-resolved as 0
    await persistence.quizzes.create({
      id: 'qz-closed',
      classId,
      chapterId: 'ch-1',
      title: 'Quiz Đã Đóng',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastOpenIso,
      closeAt: pastCloseIso,
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_CLOSE',
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastOpenIso,
      updatedAt: pastOpenIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-closed-s1',
      quizId: 'qz-closed',
      classId,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastOpenIso,
      serverEndsAt: pastCloseIso,
      submittedAt: pastCloseIso,
      score: 8,
      answers: [],
      updatedAt: pastCloseIso,
    });

    // Open quiz: student2 has 0 attempts -> blocker!
    await persistence.quizzes.create({
      id: 'qz-open',
      classId,
      chapterId: 'ch-2',
      title: 'Quiz Đang Mở',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastOpenIso,
      closeAt: futureCloseIso,
      maxAttempts: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_CLOSE',
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastOpenIso,
      updatedAt: pastOpenIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-open-s1',
      quizId: 'qz-open',
      classId,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastOpenIso,
      serverEndsAt: futureCloseIso,
      submittedAt: pastOpenIso,
      score: 10,
      answers: [],
      updatedAt: pastOpenIso,
    });

    // Assignment: student1 graded & unpublished, student2 missing grade
    await persistence.assignments.create({
      id: 'asg-final',
      classId,
      title: 'Đồ án cuối kỳ',
      description: 'Final',
      attachments: [],
      openAt: pastOpenIso,
      deadline: pastCloseIso,
      createdAt: pastOpenIso,
      updatedAt: pastOpenIso,
    });
    await persistence.submissions.create({
      id: 'sub-final-s1',
      assignmentId: 'asg-final',
      classId,
      studentId: student1.id,
      submittedAt: pastOpenIso,
      status: SubmissionStatus.DA_NOP,
      score: 9,
      isAbsent: false,
      isPublished: false,
      publishedEditCount: 0,
      gradeHistory: [],
      updatedAt: pastOpenIso,
    });

    const blockedPreview = await analyticsService.getClosurePreview(
      classId,
      staffUser,
    );
    expect(blockedPreview.canClose).toBe(false);
    expect(blockedPreview.blockers).toHaveLength(3);
    expect(blockedPreview.blockers.map((b) => b.reason)).toEqual(
      expect.arrayContaining([
        'Điểm bài tập chưa công bố',
        'Thiếu điểm bài tập (chưa chấm hoặc chưa đánh dấu Vắng)',
        'Sinh viên chưa hoàn thành Quiz (Quiz còn đang mở)',
      ]),
    );

    const rowS2Blocked = blockedPreview.rows.find(
      (r) => r.studentId === student2.id,
    );
    expect(rowS2Blocked?.scores['qz-closed']).toBe(0);

    await expect(
      analyticsService.closeClass(classId, staffUser, '10.0.0.1'),
    ).rejects.toThrow(BadRequestException);
    try {
      await analyticsService.closeClass(classId, staffUser, '10.0.0.1');
    } catch (err) {
      const resp = (err as BadRequestException).getResponse() as {
        code: string;
        details: { blockers: unknown[] };
      };
      expect(resp.code).toBe('CLASS_CLOSURE_BLOCKED');
      expect(resp.details.blockers).toHaveLength(3);
    }

    // Resolve all blockers: close qz-open, publish s1, mark s2 Vắng & publish
    await persistence.quizzes.updateById('qz-open', {
      closeAt: pastCloseIso,
    });
    await persistence.submissions.updateById('sub-final-s1', {
      isPublished: true,
      status: SubmissionStatus.DA_CO_DIEM,
    });
    await persistence.submissions.create({
      id: 'sub-final-s2',
      assignmentId: 'asg-final',
      classId,
      studentId: student2.id,
      status: SubmissionStatus.DA_CO_DIEM,
      score: null,
      isAbsent: true,
      isPublished: true,
      publishedEditCount: 0,
      gradeHistory: [],
      updatedAt: pastCloseIso,
    });

    const readyPreview = await analyticsService.getClosurePreview(
      classId,
      staffUser,
    );
    expect(readyPreview.canClose).toBe(true);
    expect(readyPreview.blockers).toHaveLength(0);

    const closedResult = await analyticsService.closeClass(
      classId,
      staffUser,
      '10.0.0.2',
    );
    expect(closedResult.alreadyClosed).toBe(true);
    expect(closedResult.canClose).toBe(false);
    expect(closedResult.classInfo.status).toBe(ClassStatus.CLOSED);
    expect(closedResult.classInfo.closedAt).toBeTruthy();

    const logs = await persistence.auditLogs.findAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe(AuditAction.CLASS_CLOSED);
    expect(logs[0].targetId).toBe(classId);
    expect(logs[0].ip).toBe('10.0.0.2');

    // BR-25: closing again throws CLASS_ALREADY_CLOSED
    try {
      await analyticsService.closeClass(classId, adminUser);
      fail('Expected CLASS_ALREADY_CLOSED');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const resp = (err as BadRequestException).getResponse() as {
        code: string;
      };
      expect(resp.code).toBe('CLASS_ALREADY_CLOSED');
    }

    // Export .xlsx
    const exported = await analyticsService.exportGradebookExcel(
      classId,
      lecturerUser,
    );
    expect(exported.filename).toBe('bang-diem-it101-01.xlsx');
    expect(exported.buffer.subarray(0, 4).toString('binary')).toBe(
      'PK\x03\x04',
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(exported.buffer as unknown as ArrayBuffer);
    const sheet = wb.getWorksheet('BangDiem');
    expect(sheet).toBeDefined();
    expect(sheet?.getRow(4).values).toEqual(
      expect.arrayContaining([
        'STT',
        'MSSV',
        'Họ và tên',
        'Email',
        '% Video',
        'ĐTB tạm tính',
      ]),
    );
    expect(sheet?.getRow(6).values).toEqual(
      expect.arrayContaining(['SV002', 'Vắng']),
    );
  });
});
