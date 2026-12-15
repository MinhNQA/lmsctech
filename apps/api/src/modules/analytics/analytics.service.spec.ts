import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  AttemptStatus,
  AuditAction,
  ClassPostType,
  ClassStatus,
  CourseStatus,
  type PublicUser,
  QuizStatus,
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

  it('computes UC14 student dashboard with completion metrics, >50% quiz pass rule, nextLesson/continueLessons, and upcomingForumTasks', async () => {
    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const futureSoonIso = new Date(nowMs + 43_200_000).toISOString();
    const futureLaterIso = new Date(nowMs + 86_400_000).toISOString();

    // vid-1 watched 90% (completed >= 80%), vid-2 watched 0%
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

    // Quiz 1: published, 2 attempts (4 and 9 -> bestScore = 9, passed = true)
    await persistence.quizzes.create({
      id: 'qz-1',
      classId,
      chapterId: 'ch-1',
      title: 'Quiz Chương 1',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastIso,
      closeAt: futureLaterIso,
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
      serverEndsAt: futureLaterIso,
      submittedAt: pastIso,
      score: 4,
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
      serverEndsAt: futureLaterIso,
      submittedAt: pastIso,
      score: 9,
      answers: [],
      updatedAt: pastIso,
    });

    // Quiz 2: published, open, score exactly 5 (50%, NOT > 50% -> passed = false -> pending!) & locked for student1
    await persistence.quizzes.create({
      id: 'qz-2',
      classId,
      chapterId: 'ch-2',
      title: 'Quiz Chương 2',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastIso,
      closeAt: futureLaterIso,
      maxAttempts: 2,
      shuffleQuestions: false,
      shuffleOptions: false,
      showAnswersPolicy: 'AFTER_CLOSE',
      isLockedForClass: false,
      lockedStudentIds: [student1.id],
      extraAttemptGrants: [],
      questions: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.quizAttempts.create({
      id: 'att-3',
      quizId: 'qz-2',
      classId,
      studentId: student1.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastIso,
      serverEndsAt: futureLaterIso,
      submittedAt: pastIso,
      score: 5,
      answers: [],
      updatedAt: pastIso,
    });

    // Forum posts: 2 future TASK posts + 1 past TASK post + 1 ANNOUNCEMENT without deadline
    await persistence.classPosts.create({
      id: 'post-later',
      classId,
      authorId: lecturerUser.id,
      authorName: lecturerUser.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.TASK,
      title: 'Nhiệm vụ 2',
      content: 'Đọc chương 2',
      deadline: futureLaterIso,
      attachments: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.classPosts.create({
      id: 'post-soon',
      classId,
      authorId: lecturerUser.id,
      authorName: lecturerUser.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.TASK,
      title: 'Nhiệm vụ 1',
      content: 'Nộp báo cáo',
      deadline: futureSoonIso,
      attachments: [
        {
          id: 'att-f1',
          title: 'Hướng dẫn',
          fileName: 'guide.pdf',
          url: '/guide.pdf',
          uploadedAt: pastIso,
        },
      ],
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    await persistence.classPosts.create({
      id: 'post-past',
      classId,
      authorId: lecturerUser.id,
      authorName: lecturerUser.fullName,
      authorRole: UserRole.LECTURER,
      type: ClassPostType.TASK,
      title: 'Nhiệm vụ đã qua',
      content: 'Đã hết hạn',
      deadline: pastIso,
      attachments: [],
      createdAt: pastIso,
      updatedAt: pastIso,
    });

    const dashboard = await analyticsService.getStudentDashboard(student1);
    expect(dashboard.totalClasses).toBe(1);
    expect(dashboard.completedClassesCount).toBe(0);
    expect(dashboard.averageVideoPercent).toBe(45);
    // 2 videos (1 completed, 0%) + 2 quizzes (1 passed, 0 passed) => (1 + 1) / 4 = 50%
    expect(dashboard.averageCompletionPercent).toBe(50);
    expect(dashboard.totalPendingItems).toBe(3); // qz-2 + post-soon + post-later

    const courseDash = dashboard.courses[0];
    expect(courseDash.year).toBe(2026);
    expect(courseDash.completedVideos).toBe(1);
    expect(courseDash.totalVideos).toBe(2);
    expect(courseDash.videoCompletionPercent).toBe(50);
    expect(courseDash.passedQuizzes).toBe(1);
    expect(courseDash.totalQuizzes).toBe(2);
    expect(courseDash.quizCompletionPercent).toBe(50);
    expect(courseDash.completionPercent).toBe(50);
    expect(courseDash.isCompleted).toBe(false);

    const qz1 = courseDash.quizzes.find((q) => q.quizId === 'qz-1');
    expect(qz1).toMatchObject({
      bestScore: 9,
      scorePercent: 90,
      passed: true,
      isLockedForStudent: false,
    });

    const qz2 = courseDash.quizzes.find((q) => q.quizId === 'qz-2');
    expect(qz2).toMatchObject({
      bestScore: 5,
      scorePercent: 50,
      passed: false,
      isLockedForStudent: true,
    });
    expect(qz2?.lockReason).toBeTruthy();

    expect(courseDash.upcomingForumTasks.map((t) => t.id)).toEqual([
      'post-soon',
      'post-later',
    ]);
    expect(courseDash.upcomingForumTasks[0].attachmentCount).toBe(1);

    expect(courseDash.pendingItems.map((p) => p.id).sort()).toEqual([
      'post-later',
      'post-soon',
      'qz-2',
    ]);

    // Next lesson must point to les-2 / vid-2 (0% < 80%)
    expect(courseDash.nextLesson).toMatchObject({
      classId,
      chapterId: 'ch-2',
      lessonId: 'les-2',
      videoId: 'vid-2',
      videoPercent: 0,
      completionPercent: 50,
    });
    expect(dashboard.continueLessons).toHaveLength(1);
    expect(dashboard.continueLessons[0].lessonId).toBe('les-2');
  });

  it('picks chapter with unpassed quiz as nextLesson when all videos >= 80%, and returns null when completed', async () => {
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
      watchedIntervals: [[0, 85]],
      watchedSec: 85,
      percent: 85,
      lastPositionSec: 85,
      updatedAt: pastIso,
    });
    await persistence.videoProgress.create({
      id: 'vpr-2',
      studentId: student1.id,
      classId,
      courseId,
      chapterId: 'ch-2',
      videoId: 'vid-2',
      durationSec: 100,
      watchedIntervals: [[0, 80]],
      watchedSec: 80,
      percent: 80,
      lastPositionSec: 80,
      updatedAt: pastIso,
    });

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

    const inProgress = await analyticsService.getStudentDashboard(student1);
    expect(inProgress.courses[0].isCompleted).toBe(false);
    expect(inProgress.courses[0].nextLesson).toMatchObject({
      chapterId: 'ch-2',
      lessonId: 'les-2',
    });

    // Pass the quiz -> class becomes completed, nextLesson becomes null
    await persistence.quizAttempts.create({
      id: 'att-pass',
      quizId: 'qz-2',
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

    const completed = await analyticsService.getStudentDashboard(student1);
    expect(completed.completedClassesCount).toBe(1);
    expect(completed.averageCompletionPercent).toBe(100);
    expect(completed.courses[0].isCompleted).toBe(true);
    expect(completed.courses[0].nextLesson).toBeNull();
    expect(completed.continueLessons).toEqual([]);
  });

  it('computes UC15 class monitor completion metrics & distribution and enforces BR-01 ownership', async () => {
    const nowMs = Date.now();
    const pastIso = new Date(nowMs - 3600_000).toISOString();
    const futureIso = new Date(nowMs + 86_400_000).toISOString();

    await expect(
      analyticsService.getClassMonitor(classId, otherLecturerUser),
    ).rejects.toThrow(ForbiddenException);

    // student1 completes both videos (>= 80%) and passes quiz -> 100% completed
    await persistence.videoProgress.create({
      id: 'vpr-s1-1',
      studentId: student1.id,
      classId,
      courseId,
      chapterId: 'ch-1',
      videoId: 'vid-1',
      durationSec: 100,
      watchedIntervals: [[0, 80]],
      watchedSec: 80,
      percent: 80,
      lastPositionSec: 80,
      updatedAt: pastIso,
    });
    await persistence.videoProgress.create({
      id: 'vpr-s1-2',
      studentId: student1.id,
      classId,
      courseId,
      chapterId: 'ch-2',
      videoId: 'vid-2',
      durationSec: 100,
      watchedIntervals: [[0, 90]],
      watchedSec: 90,
      percent: 90,
      lastPositionSec: 90,
      updatedAt: pastIso,
    });

    // student2 watches vid-1 40% (contributes 0.5/1 video unit -> 0.5 / 3 = 16.67% completion) and gets score 5 (not passed)
    await persistence.videoProgress.create({
      id: 'vpr-s2-1',
      studentId: student2.id,
      classId,
      courseId,
      chapterId: 'ch-1',
      videoId: 'vid-1',
      durationSec: 100,
      watchedIntervals: [[0, 40]],
      watchedSec: 40,
      percent: 40,
      lastPositionSec: 40,
      updatedAt: pastIso,
    });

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
      score: 5,
      answers: [],
      updatedAt: pastIso,
    });

    const monitor = await analyticsService.getClassMonitor(
      classId,
      lecturerUser,
    );
    expect(monitor.totalStudents).toBe(2);
    expect(monitor.completedStudentCount).toBe(1);
    expect(monitor.incompleteStudentCount).toBe(1);
    expect(monitor.averageVideoPercent).toBe(52.5); // (85 + 20) / 2
    expect(monitor.averageCompletionPercent).toBe(58.34); // (100 + 16.67) / 2
    expect(monitor.completionDistribution).toEqual([
      { label: '0–25%', min: 0, max: 25, count: 1 },
      { label: '25–50%', min: 25, max: 50, count: 0 },
      { label: '50–75%', min: 50, max: 75, count: 0 },
      { label: '75–99%', min: 75, max: 100, count: 0 },
      { label: '100%', min: 100, max: 100, count: 1 },
    ]);

    const s1Row = monitor.students.find((s) => s.studentId === student1.id)!;
    expect(s1Row.isCompleted).toBe(true);
    expect(s1Row.pendingCount).toBe(0);
    expect(s1Row.quizScores[0]).toMatchObject({
      quizId: 'qz-1',
      bestScore: 9,
      scorePercent: 90,
      passed: true,
      isLockedForStudent: false,
    });

    const s2Row = monitor.students.find((s) => s.studentId === student2.id)!;
    expect(s2Row.isCompleted).toBe(false);
    expect(s2Row.pendingCount).toBe(3); // 2 incomplete videos + 1 unpassed quiz
    expect(s2Row.quizScores[0].passed).toBe(false);

    const adminMonitor = await analyticsService.getClassMonitor(
      classId,
      adminUser,
    );
    expect(adminMonitor.totalStudents).toBe(2);
  });

  it('enforces UC16 quiz-only closure blockers (ignores essay assignments), closes class once, and exports completion .xlsx', async () => {
    const nowMs = Date.now();
    const pastOpenIso = new Date(nowMs - 7200_000).toISOString();
    const pastCloseIso = new Date(nowMs - 3600_000).toISOString();
    const futureCloseIso = new Date(nowMs + 86_400_000).toISOString();

    // Closed quiz: student1 passed (8), student2 has 0 attempts -> no blocker, status 'Chưa làm'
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

    // Open quiz: student1 passed (10), student2 attempted with score 5 (<= 5, not passed) -> blocker!
    await persistence.quizzes.create({
      id: 'qz-open',
      classId,
      chapterId: 'ch-2',
      title: 'Quiz Đang Mở',
      status: QuizStatus.PUBLISHED,
      durationMin: 15,
      openAt: pastOpenIso,
      closeAt: futureCloseIso,
      maxAttempts: 2,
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
    await persistence.quizAttempts.create({
      id: 'att-open-s2',
      quizId: 'qz-open',
      classId,
      studentId: student2.id,
      attemptNo: 1,
      status: AttemptStatus.DA_NOP,
      startedAt: pastOpenIso,
      serverEndsAt: futureCloseIso,
      submittedAt: pastOpenIso,
      score: 5,
      answers: [],
      updatedAt: pastOpenIso,
    });

    // Legacy assignment record should NOT create columns or blockers
    await persistence.assignments.create({
      id: 'asg-legacy',
      classId,
      title: 'Bài tập cũ',
      description: 'Legacy',
      attachments: [],
      openAt: pastOpenIso,
      deadline: pastCloseIso,
      createdAt: pastOpenIso,
      updatedAt: pastOpenIso,
    });

    const blockedPreview = await analyticsService.getClosurePreview(
      classId,
      staffUser,
    );
    expect(blockedPreview.canClose).toBe(false);
    expect(blockedPreview.columns).toHaveLength(2);
    expect(blockedPreview.columns.every((c) => c.type === 'QUIZ')).toBe(true);
    expect(blockedPreview.blockers).toHaveLength(1);
    expect(blockedPreview.blockers[0]).toMatchObject({
      studentId: student2.id,
      itemType: 'QUIZ',
      itemId: 'qz-open',
      reason: 'Sinh viên chưa đạt hoặc chưa hoàn thành bài kiểm tra đang mở',
    });
    expect(blockedPreview.note).toBe(
      'Điểm trắc nghiệm (> 50% là đạt) chỉ dùng để đánh giá hoàn thành bài kiểm tra, không tính điểm học phần.',
    );

    const rowS2Blocked = blockedPreview.rows.find(
      (r) => r.studentId === student2.id,
    )!;
    expect(rowS2Blocked.quizResults['qz-closed']).toEqual({
      score: null,
      passed: false,
      status: 'Chưa làm',
    });
    expect(rowS2Blocked.quizResults['qz-open']).toEqual({
      score: 5,
      passed: false,
      status: 'Chưa đạt',
    });

    try {
      await analyticsService.closeClass(classId, staffUser, '10.0.0.1');
      fail('Expected CLASS_CLOSURE_BLOCKED');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const resp = (err as BadRequestException).getResponse() as {
        code: string;
        details: { blockers: unknown[] };
      };
      expect(resp.code).toBe('CLASS_CLOSURE_BLOCKED');
      expect(resp.details.blockers).toHaveLength(1);
    }

    // Close qz-open and give student1 full video completion so SV001 is 'Đã hoàn thành'
    await persistence.quizzes.updateById('qz-open', {
      closeAt: pastCloseIso,
    });
    await persistence.videoProgress.create({
      id: 'vpr-s1-1',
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
      updatedAt: pastOpenIso,
    });
    await persistence.videoProgress.create({
      id: 'vpr-s1-2',
      studentId: student1.id,
      classId,
      courseId,
      chapterId: 'ch-2',
      videoId: 'vid-2',
      durationSec: 100,
      watchedIntervals: [[0, 90]],
      watchedSec: 90,
      percent: 90,
      lastPositionSec: 90,
      updatedAt: pastOpenIso,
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
    expect(exported.filename).toBe('bao-cao-hoan-thanh-it101-01.xlsx');
    expect(exported.buffer.subarray(0, 4).toString('binary')).toBe(
      'PK\x03\x04',
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(exported.buffer as unknown as ArrayBuffer);
    const sheet = wb.getWorksheet('BaoCaoHoanThanh');
    expect(sheet).toBeDefined();
    expect(sheet?.getRow(1).getCell(1).value).toBe(
      'BÁO CÁO TIẾN ĐỘ HOÀN THÀNH LỚP HỌC PHẦN',
    );
    expect(sheet?.getRow(4).values).toEqual(
      expect.arrayContaining([
        'STT',
        'MSSV',
        'Họ và tên',
        'Email',
        'Video (%)',
        'Trắc nghiệm đạt',
        'Tỷ lệ hoàn thành (%)',
        'Quiz Đã Đóng',
        'Quiz Đang Mở',
        'Kết quả lớp',
      ]),
    );
    expect(sheet?.getRow(5).values).toEqual(
      expect.arrayContaining(['SV001', '2/2', 100, 'Đã hoàn thành']),
    );
    expect(sheet?.getRow(6).values).toEqual(
      expect.arrayContaining(['SV002', '0/2', 'Chưa làm', 'Chưa hoàn thành']),
    );
  });
});
