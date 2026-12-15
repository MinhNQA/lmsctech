import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  AttemptStatus,
  AuditAction,
  ClassStatus,
  CourseStatus,
  type PublicUser,
  QuizStatus,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { QuizExpiryScheduler } from './quiz-expiry.scheduler';
import { QuizzesService } from './quizzes.service';

describe('QuizzesService', () => {
  let persistence: PersistenceRouterService;
  let auditService: AuditService;
  let quizzesService: QuizzesService;
  let student: PublicUser;
  let otherStudent: PublicUser;
  let lecturer: PublicUser;
  let otherLecturer: PublicUser;

  const nowIso = '2026-01-01T00:00:00.000Z';
  const openAt = new Date(Date.now() - 60 * 60_000).toISOString();
  const closeAt = new Date(Date.now() + 2 * 60 * 60_000).toISOString();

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
    quizzesService = new QuizzesService(persistence, auditService);

    student = {
      id: 'usr-sv-01',
      username: 'sv01',
      email: 'sv01@ctech.edu.vn',
      fullName: 'Sinh viên Một',
      role: UserRole.STUDENT,
      studentCode: 'SV001',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    otherStudent = {
      id: 'usr-sv-02',
      username: 'sv02',
      email: 'sv02@ctech.edu.vn',
      fullName: 'Sinh viên Hai',
      role: UserRole.STUDENT,
      studentCode: 'SV002',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    lecturer = {
      id: 'usr-gv-01',
      username: 'gv01',
      email: 'gv01@ctech.edu.vn',
      fullName: 'Giảng viên Một',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    otherLecturer = {
      id: 'usr-gv-02',
      username: 'gv02',
      email: 'gv02@ctech.edu.vn',
      fullName: 'Giảng viên Hai',
      role: UserRole.LECTURER,
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    for (const u of [student, otherStudent, lecturer, otherLecturer]) {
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
      createdAt: nowIso,
      updatedAt: nowIso,
      chapters: [
        {
          id: 'chp-video',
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
          id: 'chp-novideo',
          title: 'Chương 2: Không video',
          order: 2,
          lessons: [
            {
              id: 'les-02',
              title: 'Bài 2 (tài liệu)',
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
      lecturerId: lecturer.id,
      maxStudents: 50,
      status: ClassStatus.OPEN,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await persistence.classes.create({
      id: 'cls-open-2',
      code: 'WEB101-02',
      name: 'Lớp Web 02',
      courseId: 'crs-01',
      subjectCode: 'IT101',
      termCode: '2026A',
      lecturerId: lecturer.id,
      maxStudents: 50,
      status: ClassStatus.OPEN,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await persistence.enrollments.create({
      id: 'enr-01',
      classId: 'cls-open',
      studentId: student.id,
      enrolledAt: nowIso,
    });
  });

  async function createPublishedQuiz(overrides?: {
    chapterId?: string;
    maxAttempts?: number | null;
    durationMin?: number;
    openAt?: string;
    closeAt?: string;
    showAnswersPolicy?: 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER';
  }) {
    const created = await quizzesService.create(
      {
        classId: 'cls-open',
        chapterId: overrides?.chapterId ?? 'chp-novideo',
        title: 'Quiz Chương 2',
        durationMin: overrides?.durationMin ?? 30,
        openAt: overrides?.openAt ?? openAt,
        closeAt: overrides?.closeAt ?? closeAt,
        ...(overrides?.maxAttempts !== undefined
          ? { maxAttempts: overrides.maxAttempts }
          : {}),
        showAnswersPolicy: overrides?.showAnswersPolicy ?? 'AFTER_SUBMIT',
        questions: [
          {
            id: 'q-1',
            stem: '1 + 1 = ?',
            explanation: 'Vì 1 cộng 1 bằng 2',
            options: [
              { id: 'opt-1a', text: '1', isCorrect: false },
              { id: 'opt-1b', text: '2', isCorrect: true },
            ],
          },
          {
            id: 'q-2',
            stem: '2 + 2 = ?',
            explanation: 'Vì 2 cộng 2 bằng 4',
            options: [
              { id: 'opt-2a', text: '3', isCorrect: false },
              { id: 'opt-2b', text: '4', isCorrect: true },
            ],
          },
          {
            id: 'q-3',
            stem: '3 + 3 = ?',
            explanation: 'Vì 3 cộng 3 bằng 6',
            options: [
              { id: 'opt-3a', text: '6', isCorrect: true },
              { id: 'opt-3b', text: '5', isCorrect: false },
            ],
          },
        ],
      },
      lecturer,
    );

    return quizzesService.publish(created.id, lecturer);
  }

  it('AC-01 & BR-18 & NFR-REL-05: runs create -> publish -> start -> save -> idempotent submit with 0-10 rounding', async () => {
    const quiz = await createPublishedQuiz({ maxAttempts: 2 });
    expect(quiz.status).toBe(QuizStatus.PUBLISHED);
    expect(quiz.maxAttempts).toBe(2);

    const runtime = await quizzesService.startAttempt(quiz.id, student);
    expect(runtime.resumed).toBe(false);
    expect(runtime.attempt.attemptNo).toBe(1);
    expect(runtime.questions).toHaveLength(3);

    await quizzesService.saveAnswers(
      runtime.attempt.id,
      {
        answers: [
          { questionId: 'q-1', optionId: 'opt-1b' },
          { questionId: 'q-2', optionId: 'opt-2b' },
        ],
        idempotencyKey: 'save-1',
      },
      student,
    );

    // Idempotent duplicate save
    const dupSave = await quizzesService.saveAnswers(
      runtime.attempt.id,
      {
        answers: [{ questionId: 'q-1', optionId: 'opt-1a' }],
        idempotencyKey: 'save-1',
      },
      student,
    );
    expect(dupSave.savedCount).toBe(2);

    // 2/3 correct => 6.67 on 0-10 scale (BR-18)
    const result = await quizzesService.submitAttempt(
      runtime.attempt.id,
      { idempotencyKey: 'submit-1' },
      student,
    );
    expect(result.correctCount).toBe(2);
    expect(result.totalQuestions).toBe(3);
    expect(result.score).toBe(6.67);
    expect(result.bestScore).toBe(6.67);
    expect(result.canViewAnswers).toBe(true);
    expect(result.questionBreakdown).toHaveLength(3);

    // Idempotent second submit returns same result without throwing
    const repeatSubmit = await quizzesService.submitAttempt(
      runtime.attempt.id,
      { idempotencyKey: 'submit-1' },
      student,
    );
    expect(repeatSubmit.score).toBe(6.67);

    const summary = await quizzesService.getStudentQuizResults(
      quiz.id,
      student,
    );
    expect(summary.attemptsUsed).toBe(1);
    expect(summary.bestScore).toBe(6.67);
  });

  it('NFR-SEC-05: strips isCorrect and explanation from student getById, startAttempt, resumeAttempt, and restricted results', async () => {
    const quiz = await createPublishedQuiz({ showAnswersPolicy: 'NEVER' });

    const studentQuiz = await quizzesService.getById(quiz.id, student);
    for (const q of studentQuiz.questions) {
      expect(q).not.toHaveProperty('explanation');
      for (const opt of q.options) {
        expect(opt).not.toHaveProperty('isCorrect');
      }
    }

    const runtime = await quizzesService.startAttempt(quiz.id, student);
    for (const q of runtime.questions) {
      expect(q).not.toHaveProperty('explanation');
      for (const opt of q.options) {
        expect(opt).not.toHaveProperty('isCorrect');
      }
    }

    const resumed = await quizzesService.resumeAttempt(
      runtime.attempt.id,
      student,
    );
    for (const q of resumed.questions) {
      expect(q).not.toHaveProperty('explanation');
      for (const opt of q.options) {
        expect(opt).not.toHaveProperty('isCorrect');
      }
    }

    const submitted = await quizzesService.submitAttempt(
      runtime.attempt.id,
      {},
      student,
    );
    expect(submitted.canViewAnswers).toBe(false);
    expect(submitted.questionBreakdown).toBeUndefined();
  });

  it('BR-02..04: enforces 80% chapter video gate and bypasses gate when chapter has 0 videos', async () => {
    const gatedQuiz = await createPublishedQuiz({ chapterId: 'chp-video' });
    const noVideoQuiz = await createPublishedQuiz({ chapterId: 'chp-novideo' });

    // 0-video chapter bypasses gate immediately
    const listBefore = await quizzesService.list(student, 'cls-open');
    const noVidItem = listBefore.find((q) => q.id === noVideoQuiz.id)!;
    expect(noVidItem.bypassedNoVideo).toBe(true);
    expect(noVidItem.videoGateUnlocked).toBe(true);
    expect(noVidItem.chapterVideoPercent).toBe(100);

    // 50% watched on chp-video => VIDEO_GATE_LOCKED
    await persistence.videoProgress.create({
      id: 'vpr-01',
      studentId: student.id,
      classId: 'cls-open',
      courseId: 'crs-01',
      chapterId: 'chp-video',
      videoId: 'vid-01',
      durationSec: 100,
      watchedIntervals: [[0, 50]],
      watchedSec: 50,
      percent: 50,
      lastPositionSec: 50,
      updatedAt: nowIso,
    });

    try {
      await quizzesService.startAttempt(gatedQuiz.id, student);
      fail('Expected VIDEO_GATE_LOCKED');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'VIDEO_GATE_LOCKED',
      });
    }

    // Reach 80% => unlocked
    await persistence.videoProgress.updateById('vpr-01', {
      watchedIntervals: [[0, 80]],
      watchedSec: 80,
      percent: 80,
    });

    const started = await quizzesService.startAttempt(gatedQuiz.id, student);
    expect(started.attempt.status).toBe(AttemptStatus.DANG_LAM);
  });

  it('AC-02 & BR-08: enforces 5-attempt cap, grants extra attempt, and blocks decreasing maxAttempts after publish', async () => {
    const quiz = await createPublishedQuiz({ maxAttempts: 5 });

    // BR-08: cannot decrease maxAttempts after publish
    await expect(
      quizzesService.update(quiz.id, { maxAttempts: 3 }, lecturer),
    ).rejects.toThrow(BadRequestException);

    // Exhaust all 5 attempts
    for (let i = 1; i <= 5; i += 1) {
      const rt = await quizzesService.startAttempt(quiz.id, student);
      await quizzesService.submitAttempt(rt.attempt.id, {}, student);
    }

    // 6th attempt rejected with ATTEMPTS_EXHAUSTED
    try {
      await quizzesService.startAttempt(quiz.id, student);
      fail('Expected ATTEMPTS_EXHAUSTED');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        code: 'ATTEMPTS_EXHAUSTED',
      });
    }

    // Grant +1 extra attempt => 6th attempt succeeds
    await quizzesService.grantExtraAttempt(
      quiz.id,
      { studentId: student.id, extraAttempts: 1 },
      lecturer,
    );

    const sixth = await quizzesService.startAttempt(quiz.id, student);
    expect(sixth.attempt.attemptNo).toBe(6);
  });

  it('AC-04: resumes active DangLam attempt without consuming an extra turn', async () => {
    const quiz = await createPublishedQuiz({ maxAttempts: 1 });

    const firstStart = await quizzesService.startAttempt(quiz.id, student);
    await quizzesService.saveAnswers(
      firstStart.attempt.id,
      { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
      student,
    );

    // Calling startAttempt again returns existing active attempt with resumed: true
    const secondStart = await quizzesService.startAttempt(quiz.id, student);
    expect(secondStart.resumed).toBe(true);
    expect(secondStart.attempt.id).toBe(firstStart.attempt.id);
    expect(secondStart.attempt.answers).toHaveLength(1);

    const attempts = await persistence.quizAttempts.findMany({
      quizId: quiz.id,
      studentId: student.id,
    });
    expect(attempts).toHaveLength(1);
  });

  it('AC-05: auto-submits expired attempts lazily and via autoSubmitExpiredAttempts()', async () => {
    const quiz = await createPublishedQuiz({ durationMin: 10 });
    const started = await quizzesService.startAttempt(quiz.id, student);

    await quizzesService.saveAnswers(
      started.attempt.id,
      {
        answers: [
          { questionId: 'q-1', optionId: 'opt-1b' },
          { questionId: 'q-2', optionId: 'opt-2b' },
          { questionId: 'q-3', optionId: 'opt-3a' },
        ],
      },
      student,
    );

    // Force serverEndsAt into the past
    await persistence.quizAttempts.updateById(started.attempt.id, {
      serverEndsAt: new Date(Date.now() - 5_000).toISOString(),
    });

    const count = await quizzesService.autoSubmitExpiredAttempts();
    expect(count).toBe(1);

    const stored = await persistence.quizAttempts.findById(started.attempt.id);
    expect(stored?.status).toBe(AttemptStatus.DA_NOP);
    expect(stored?.submitReason).toBe('TIME_EXPIRED');
    expect(stored?.score).toBe(10);

    // Scheduler skips interval in test environment and cleans up safely
    const scheduler = new QuizExpiryScheduler(quizzesService);
    scheduler.onModuleInit();
    scheduler.onModuleDestroy();
  });

  it('BR-12: blocks adding/removing questions after attempts exist, regrades DaNop attempts and records QUIZ_KEY_UPDATED on key fix', async () => {
    const quiz = await createPublishedQuiz({ maxAttempts: 2 });
    const started = await quizzesService.startAttempt(quiz.id, student);
    // Student picked opt-1a (originally wrong), opt-2b (correct), opt-3a (correct) => 2/3 = 6.67
    await quizzesService.submitAttempt(
      started.attempt.id,
      {
        answers: [
          { questionId: 'q-1', optionId: 'opt-1a' },
          { questionId: 'q-2', optionId: 'opt-2b' },
          { questionId: 'q-3', optionId: 'opt-3a' },
        ],
      },
      student,
    );

    // Adding/removing questions throws 400 QUIZ_HAS_ATTEMPTS
    try {
      await quizzesService.update(
        quiz.id,
        {
          questions: quiz.questions.slice(0, 2).map((q) => ({
            id: q.id,
            stem: q.stem,
            options: q.options.map((o) => ({
              id: o.id,
              text: o.text,
              isCorrect: o.isCorrect === true,
            })),
          })),
        },
        lecturer,
      );
      fail('Expected QUIZ_HAS_ATTEMPTS');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toMatchObject({
        code: 'QUIZ_HAS_ATTEMPTS',
      });
    }

    // Fix key on q-1 so opt-1a is now correct => student score regrades from 6.67 to 10
    const updatedQuiz = await quizzesService.update(
      quiz.id,
      {
        reason: 'Sửa đáp án đúng câu 1',
        questions: quiz.questions.map((q) =>
          q.id === 'q-1'
            ? {
                id: q.id,
                stem: q.stem,
                explanation: 'Cập nhật giải thích',
                options: q.options.map((o) => ({
                  id: o.id,
                  text: o.text,
                  isCorrect: o.id === 'opt-1a',
                })),
              }
            : {
                id: q.id,
                stem: q.stem,
                explanation: q.explanation,
                options: q.options.map((o) => ({
                  id: o.id,
                  text: o.text,
                  isCorrect: o.isCorrect === true,
                })),
              },
        ),
      },
      lecturer,
    );

    expect(updatedQuiz.questions[0].version).toBe(2);
    expect(updatedQuiz.questions[1].version).toBe(1);

    const regraded = await persistence.quizAttempts.findById(
      started.attempt.id,
    );
    expect(regraded?.score).toBe(10);

    const audits = await persistence.auditLogs.findMany({
      action: AuditAction.QUIZ_KEY_UPDATED,
      targetId: quiz.id,
    });
    expect(audits).toHaveLength(1);
    expect(audits[0].reason).toBe('Sửa đáp án đúng câu 1');
  });

  it('supports importQuestions validation and duplicate as DRAFT with empty grants', async () => {
    const importResult = quizzesService.importQuestions({
      rows: [
        {
          stem: 'Valid Q',
          options: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
        {
          stem: 'Invalid Q (2 correct)',
          options: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: true },
          ],
        },
      ],
    });
    expect(importResult.validCount).toBe(1);
    expect(importResult.errorCount).toBe(1);
    expect(importResult.errors[0].rowNumber).toBe(2);

    const quiz = await createPublishedQuiz();
    await quizzesService.grantExtraAttempt(
      quiz.id,
      { studentId: student.id, extraAttempts: 2 },
      lecturer,
    );

    const dup = await quizzesService.duplicate(
      quiz.id,
      {
        targetClassId: 'cls-open-2',
        targetChapterId: 'chp-novideo',
        title: 'Bản sao Lớp 2',
      },
      lecturer,
    );
    expect(dup.status).toBe(QuizStatus.DRAFT);
    expect(dup.classId).toBe('cls-open-2');
    expect(dup.extraAttemptGrants).toEqual([]);
    expect(dup.questions[0].id).not.toBe(quiz.questions[0].id);

    await expect(
      quizzesService.getById(quiz.id, otherLecturer),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces >50% quiz pass threshold (score 5.0 -> false, score 5.5 -> true) across results and list DTOs', async () => {
    const questions = Array.from({ length: 20 }, (_, idx) => ({
      id: `q-pass-${idx + 1}`,
      stem: `Question ${idx + 1}`,
      options: [
        { id: `opt-pass-${idx + 1}-a`, text: 'Correct', isCorrect: true },
        { id: `opt-pass-${idx + 1}-b`, text: 'Wrong', isCorrect: false },
      ],
    }));

    const created = await quizzesService.create(
      {
        classId: 'cls-open',
        chapterId: 'chp-novideo',
        title: 'Quiz 20 câu kiểm tra ngưỡng đạt',
        durationMin: 30,
        openAt,
        closeAt,
        maxAttempts: 2,
        showAnswersPolicy: 'AFTER_SUBMIT',
        questions,
      },
      lecturer,
    );
    const quiz = await quizzesService.publish(created.id, lecturer);

    // Attempt 1: 10/20 => score 5.0 (50%) => passed: false
    const attempt1 = await quizzesService.startAttempt(quiz.id, student);
    const answers10 = questions.map((q, idx) => ({
      questionId: q.id,
      optionId: idx < 10 ? `opt-pass-${idx + 1}-a` : `opt-pass-${idx + 1}-b`,
    }));
    const result1 = await quizzesService.submitAttempt(
      attempt1.attempt.id,
      { answers: answers10 },
      student,
    );
    expect(result1.score).toBe(5);
    expect(result1.scorePercent).toBe(50);
    expect(result1.passed).toBe(false);

    const summaryAfter1 = await quizzesService.getStudentQuizResults(
      quiz.id,
      student,
    );
    expect(summaryAfter1.bestScore).toBe(5);
    expect(summaryAfter1.scorePercent).toBe(50);
    expect(summaryAfter1.passed).toBe(false);

    // Attempt 2: 11/20 => score 5.5 (55%) => passed: true
    const attempt2 = await quizzesService.startAttempt(quiz.id, student);
    const answers11 = questions.map((q, idx) => ({
      questionId: q.id,
      optionId: idx < 11 ? `opt-pass-${idx + 1}-a` : `opt-pass-${idx + 1}-b`,
    }));
    const result2 = await quizzesService.submitAttempt(
      attempt2.attempt.id,
      { answers: answers11 },
      student,
    );
    expect(result2.score).toBe(5.5);
    expect(result2.scorePercent).toBe(55);
    expect(result2.passed).toBe(true);

    const fetchedResult2 = await quizzesService.getAttemptResult(
      attempt2.attempt.id,
      student,
    );
    expect(fetchedResult2.scorePercent).toBe(55);
    expect(fetchedResult2.passed).toBe(true);

    const summaryAfter2 = await quizzesService.getStudentQuizResults(
      quiz.id,
      student,
    );
    expect(summaryAfter2.bestScore).toBe(5.5);
    expect(summaryAfter2.scorePercent).toBe(55);
    expect(summaryAfter2.passed).toBe(true);

    const studentList = await quizzesService.list(student, 'cls-open');
    const listedQuiz = studentList.find((q) => q.id === quiz.id)!;
    expect(listedQuiz.bestScore).toBe(5.5);
    expect(listedQuiz.scorePercent).toBe(55);
    expect(listedQuiz.passed).toBe(true);
  });

  it('locks and unlocks whole class via updateLock, blocks startAttempt & saveAnswers with QUIZ_LOCKED_BY_LECTURER, and records audit log', async () => {
    const quiz = await createPublishedQuiz({ maxAttempts: 2 });
    const activeRuntime = await quizzesService.startAttempt(quiz.id, student);

    const lockedDto = await quizzesService.updateLock(
      quiz.id,
      { isLockedForClass: true },
      lecturer,
    );
    expect(lockedDto.isLockedForClass).toBe(true);
    expect(lockedDto.lockedStudentIds).toEqual([]);

    const studentList = await quizzesService.list(student, 'cls-open');
    const studentQuizItem = studentList.find((q) => q.id === quiz.id)!;
    expect(studentQuizItem.isLockedForClass).toBe(true);
    expect(studentQuizItem.isLockedForCurrentStudent).toBe(true);
    expect(studentQuizItem.lockReason).toBeTruthy();
    expect(studentQuizItem.lockedStudentIds).toBeUndefined();

    // saveAnswers on existing attempt blocked while locked
    try {
      await quizzesService.saveAnswers(
        activeRuntime.attempt.id,
        { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
        student,
      );
      fail('Expected QUIZ_LOCKED_BY_LECTURER on saveAnswers');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'QUIZ_LOCKED_BY_LECTURER',
      });
    }

    // startAttempt blocked while locked
    try {
      await quizzesService.startAttempt(quiz.id, student);
      fail('Expected QUIZ_LOCKED_BY_LECTURER on startAttempt');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'QUIZ_LOCKED_BY_LECTURER',
      });
    }

    // Unlock whole class => saveAnswers & startAttempt work again
    const unlockedDto = await quizzesService.updateLock(
      quiz.id,
      { isLockedForClass: false },
      lecturer,
    );
    expect(unlockedDto.isLockedForClass).toBe(false);

    const saved = await quizzesService.saveAnswers(
      activeRuntime.attempt.id,
      { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
      student,
    );
    expect(saved.savedCount).toBe(1);

    const resumed = await quizzesService.startAttempt(quiz.id, student);
    expect(resumed.attempt.id).toBe(activeRuntime.attempt.id);

    const lockAudits = await persistence.auditLogs.findMany({
      action: AuditAction.QUIZ_LOCK_UPDATED,
      targetId: quiz.id,
    });
    expect(lockAudits).toHaveLength(2);
    expect(lockAudits[0].targetType).toBe('quiz');
    expect(lockAudits[0].oldValue).toEqual({
      isLockedForClass: false,
      lockedStudentIds: [],
    });
    expect(lockAudits[0].newValue).toEqual({
      isLockedForClass: true,
      lockedStudentIds: [],
    });
  });

  it('locks and unlocks individual student via updateLock, blocking only locked student with QUIZ_LOCKED_FOR_STUDENT', async () => {
    await persistence.enrollments.create({
      id: 'enr-02',
      classId: 'cls-open',
      studentId: otherStudent.id,
      enrolledAt: nowIso,
    });

    const quiz = await createPublishedQuiz({ maxAttempts: 2 });
    const studentAttempt = await quizzesService.startAttempt(quiz.id, student);

    // Rejects non-enrolled studentId
    await expect(
      quizzesService.updateLock(
        quiz.id,
        { studentId: 'usr-not-enrolled', locked: true },
        lecturer,
      ),
    ).rejects.toThrow(BadRequestException);

    // Lock only `student`
    const lockedDto = await quizzesService.updateLock(
      quiz.id,
      { studentId: student.id, locked: true },
      lecturer,
    );
    expect(lockedDto.isLockedForClass).toBe(false);
    expect(lockedDto.lockedStudentIds).toEqual([student.id]);

    // Locked student blocked on saveAnswers and startAttempt
    try {
      await quizzesService.saveAnswers(
        studentAttempt.attempt.id,
        { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
        student,
      );
      fail('Expected QUIZ_LOCKED_FOR_STUDENT on saveAnswers');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'QUIZ_LOCKED_FOR_STUDENT',
      });
    }

    try {
      await quizzesService.startAttempt(quiz.id, student);
      fail('Expected QUIZ_LOCKED_FOR_STUDENT on startAttempt');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'QUIZ_LOCKED_FOR_STUDENT',
      });
    }

    // Other enrolled student can still start and save answers
    const otherRuntime = await quizzesService.startAttempt(
      quiz.id,
      otherStudent,
    );
    const otherSaved = await quizzesService.saveAnswers(
      otherRuntime.attempt.id,
      { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
      otherStudent,
    );
    expect(otherSaved.savedCount).toBe(1);

    // Unlock `student` => allowed again
    const unlockedDto = await quizzesService.updateLock(
      quiz.id,
      { studentId: student.id, locked: false },
      lecturer,
    );
    expect(unlockedDto.lockedStudentIds).toEqual([]);

    const savedAfterUnlock = await quizzesService.saveAnswers(
      studentAttempt.attempt.id,
      { answers: [{ questionId: 'q-1', optionId: 'opt-1b' }] },
      student,
    );
    expect(savedAfterUnlock.savedCount).toBe(1);

    const audits = await persistence.auditLogs.findMany({
      action: AuditAction.QUIZ_LOCK_UPDATED,
      targetId: quiz.id,
    });
    expect(audits).toHaveLength(2);
    expect(audits[0].newValue).toEqual({
      isLockedForClass: false,
      lockedStudentIds: [student.id],
    });
    expect(audits[1].newValue).toEqual({
      isLockedForClass: false,
      lockedStudentIds: [],
    });
  });
});
