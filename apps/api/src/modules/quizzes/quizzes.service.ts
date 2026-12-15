import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttemptStatus,
  AuditAction,
  type ChapterEntity,
  type ClassEntity,
  ClassStatus,
  type CourseEntity,
  type ExtraAttemptGrant,
  type ImportQuizQuestionsResultDto,
  type PublicUser,
  type QuizAnswerEntry,
  type QuizAttemptEntity,
  type QuizAttemptResultDetailDto,
  type QuizAttemptRuntimeDto,
  type QuizEntity,
  type QuizListItemDto,
  type QuizOptionEntity,
  type QuizQuestionEntity,
  type QuizQuestionInputDto,
  type QuizQuestionResultBreakdown,
  QuizStatus,
  type SanitizedQuizQuestion,
  type SaveQuizAnswerItemDto,
  type SaveQuizAnswersResponseDto,
  type StudentQuizResultsSummaryDto,
  UserRole,
  type VideoItem,
  type VideoProgressEntity,
} from '@lms/shared';
import { randomUUID } from 'node:crypto';
import { isQuizPassed } from '../../common/utils/completion.util';
import { computeChapterWatchSummary } from '../../common/utils/video-intervals.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { DuplicateQuizDto } from './dto/duplicate-quiz.dto';
import { GrantAttemptDto } from './dto/grant-attempt.dto';
import { ImportQuestionsDto } from './dto/import-questions.dto';
import { SaveAnswersDto } from './dto/save-answers.dto';
import { SubmitQuizDto } from './dto/submit-quiz.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';
import { UpdateQuizLockDto } from './dto/update-quiz-lock.dto';

export type SanitizedQuizEntity = Omit<QuizEntity, 'questions'> & {
  questions: SanitizedQuizQuestion[];
};

@Injectable()
export class QuizzesService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Sanitizes quiz questions for student delivery by stripping `isCorrect` and `explanation`.
   * Applies Fisher-Yates shuffling on shallow copies when requested (NFR-SEC-05).
   */
  sanitizeQuestions(
    questions: readonly QuizQuestionEntity[],
    shuffleQ: boolean,
    shuffleO: boolean,
  ): SanitizedQuizQuestion[] {
    const orderedQuestions = shuffleQ
      ? this.shuffleArray([...questions])
      : [...questions];

    return orderedQuestions.map((q) => {
      const orderedOptions = shuffleO
        ? this.shuffleArray([...q.options])
        : [...q.options];

      return {
        id: q.id,
        stem: q.stem,
        options: orderedOptions.map((opt) => ({
          id: opt.id,
          text: opt.text,
        })),
      };
    });
  }

  async list(user: PublicUser, classId?: string): Promise<QuizListItemDto[]> {
    const [allClasses, allCourses, allQuizzes, allAttempts, allEnrollments] =
      await Promise.all([
        this.persistence.classes.findAll(),
        this.persistence.courses.findAll(),
        this.persistence.quizzes.findAll(),
        this.persistence.quizAttempts.findAll(),
        user.role === UserRole.STUDENT
          ? this.persistence.enrollments.findMany({ studentId: user.id })
          : Promise.resolve([]),
      ]);

    const classById = new Map(allClasses.map((c) => [c.id, c]));
    const courseById = new Map(allCourses.map((c) => [c.id, c]));
    const enrolledClassIds = new Set(allEnrollments.map((e) => e.classId));

    if (classId) {
      const targetClass = classById.get(classId);
      if (!targetClass) {
        throw new NotFoundException({
          code: 'CLASS_NOT_FOUND',
          message: 'Không tìm thấy lớp học.',
        });
      }
      this.assertClassListAccess(targetClass, user, enrolledClassIds);
    }

    const accessibleClassIds = new Set<string>();
    for (const cls of allClasses) {
      if (classId && cls.id !== classId) {
        continue;
      }
      if (this.canAccessClassInList(cls, user, enrolledClassIds)) {
        accessibleClassIds.add(cls.id);
      }
    }

    const filteredQuizzes = allQuizzes.filter((q) => {
      if (!accessibleClassIds.has(q.classId)) {
        return false;
      }
      if (user.role === UserRole.STUDENT && q.status !== QuizStatus.PUBLISHED) {
        return false;
      }
      return true;
    });

    const quizById = new Map(filteredQuizzes.map((q) => [q.id, q]));

    // Lazily auto-submit any expired active attempts for the current student
    if (user.role === UserRole.STUDENT) {
      const nowMs = Date.now();
      for (let i = 0; i < allAttempts.length; i += 1) {
        const attempt = allAttempts[i];
        if (
          attempt.studentId !== user.id ||
          attempt.status !== AttemptStatus.DANG_LAM
        ) {
          continue;
        }
        const quiz = quizById.get(attempt.quizId);
        if (!quiz) {
          continue;
        }
        const updated = await this.expireAttemptIfNeeded(attempt, quiz, nowMs);
        allAttempts[i] = updated;
      }
    }

    const studentVideoProgress =
      user.role === UserRole.STUDENT
        ? await this.persistence.videoProgress.findMany({
            studentId: user.id,
          })
        : [];

    const attemptsByQuiz = new Map<string, QuizAttemptEntity[]>();
    for (const attempt of allAttempts) {
      const list = attemptsByQuiz.get(attempt.quizId) ?? [];
      list.push(attempt);
      attemptsByQuiz.set(attempt.quizId, list);
    }

    return filteredQuizzes
      .map((quiz) => {
        const cls = classById.get(quiz.classId);
        const course = cls ? courseById.get(cls.courseId) : undefined;
        const quizAttempts = attemptsByQuiz.get(quiz.id) ?? [];
        return this.buildQuizListItem(
          quiz,
          course,
          quizAttempts,
          user,
          studentVideoProgress,
        );
      })
      .sort((a, b) => a.openAt.localeCompare(b.openAt));
  }

  async getById(
    id: string,
    user: PublicUser,
  ): Promise<QuizEntity | SanitizedQuizEntity> {
    const quiz = await this.findQuizOrThrow(id);
    const cls = await this.findClassOrThrow(quiz.classId);

    if (user.role === UserRole.ADMIN) {
      return quiz;
    }

    if (user.role === UserRole.LECTURER) {
      this.assertLecturerOrAdminOwner(cls, user);
      return quiz;
    }

    if (user.role === UserRole.STUDENT) {
      await this.assertStudentEnrolled(cls.id, user.id);
      if (quiz.status !== QuizStatus.PUBLISHED) {
        throw new ForbiddenException({
          code: 'QUIZ_NOT_PUBLISHED',
          message: 'Quiz chưa được xuất bản.',
        });
      }

      const { lockedStudentIds: _omitLockedStudentIds, ...studentQuiz } = quiz;
      return {
        ...studentQuiz,
        extraAttemptGrants: quiz.extraAttemptGrants.filter(
          (g) => g.studentId === user.id,
        ),
        questions: this.sanitizeQuestions(quiz.questions, false, false),
      };
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền truy cập Quiz này.',
    });
  }

  async create(dto: CreateQuizDto, user: PublicUser): Promise<QuizEntity> {
    const cls = await this.findClassOrThrow(dto.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    const course = await this.findCourseOrThrow(cls.courseId);
    this.assertChapterExists(course, dto.chapterId);

    this.validateWindowAndDuration(dto.openAt, dto.closeAt, dto.durationMin);

    const maxAttempts =
      dto.maxAttempts === undefined ? 1 : this.validateMaxAttempts(dto.maxAttempts);

    const now = new Date().toISOString();
    const normalizedQuestions = this.normalizeQuestions(
      dto.questions ?? [],
      course.subjectCode,
    );

    const quiz: QuizEntity = {
      id: `qz-${randomUUID()}`,
      classId: cls.id,
      chapterId: dto.chapterId,
      title: dto.title.trim(),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      status: QuizStatus.DRAFT,
      durationMin: dto.durationMin,
      openAt: dto.openAt,
      closeAt: dto.closeAt,
      maxAttempts,
      shuffleQuestions: dto.shuffleQuestions ?? false,
      shuffleOptions: dto.shuffleOptions ?? false,
      showAnswersPolicy: dto.showAnswersPolicy ?? 'AFTER_CLOSE',
      isLockedForClass: false,
      lockedStudentIds: [],
      extraAttemptGrants: [],
      questions: normalizedQuestions,
      createdAt: now,
      updatedAt: now,
    };

    return this.persistence.quizzes.create(quiz);
  }

  async update(
    id: string,
    dto: UpdateQuizDto,
    user: PublicUser,
  ): Promise<QuizEntity> {
    const quiz = await this.findQuizOrThrow(id);
    const cls = await this.findClassOrThrow(quiz.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    const course = await this.findCourseOrThrow(cls.courseId);

    if (dto.chapterId !== undefined) {
      this.assertChapterExists(course, dto.chapterId);
    }

    const nextOpenAt = dto.openAt ?? quiz.openAt;
    const nextCloseAt = dto.closeAt ?? quiz.closeAt;
    const nextDuration = dto.durationMin ?? quiz.durationMin;
    this.validateWindowAndDuration(nextOpenAt, nextCloseAt, nextDuration);

    let nextMaxAttempts = quiz.maxAttempts;
    if (dto.maxAttempts !== undefined) {
      nextMaxAttempts = this.validateMaxAttempts(dto.maxAttempts);
      if (quiz.status === QuizStatus.PUBLISHED) {
        if (
          (quiz.maxAttempts === null && nextMaxAttempts !== null) ||
          (quiz.maxAttempts !== null &&
            nextMaxAttempts !== null &&
            nextMaxAttempts < quiz.maxAttempts)
        ) {
          throw new BadRequestException({
            code: 'ATTEMPTS_CANNOT_DECREASE',
            message:
              'Không thể giảm số lượt làm bài tối đa sau khi Quiz đã xuất bản.',
          });
        }
      }
    }

    const existingAttempts = await this.persistence.quizAttempts.findMany({
      quizId: quiz.id,
    });
    const hasAttempts = existingAttempts.length > 0;

    let nextQuestions = quiz.questions;
    let keyOrExplanationChanged = false;
    const existingById = new Map(quiz.questions.map((q) => [q.id, q]));

    if (dto.questions !== undefined) {
      const normalized = this.normalizeQuestions(
        dto.questions,
        course.subjectCode,
        existingById,
      );

      if (hasAttempts) {
        const existingIds = new Set(quiz.questions.map((q) => q.id));
        const incomingIds = new Set(normalized.map((q) => q.id));

        if (
          normalized.length !== quiz.questions.length ||
          incomingIds.size !== existingIds.size ||
          normalized.some((q) => !existingIds.has(q.id))
        ) {
          throw new BadRequestException({
            code: 'QUIZ_HAS_ATTEMPTS',
            message:
              'Không thể thêm hoặc xóa câu hỏi khi đã có sinh viên làm bài.',
          });
        }

        if (quiz.status === QuizStatus.PUBLISHED) {
          this.assertValidQuestionsForPublish(normalized);
        }

        nextQuestions = normalized.map((incomingQ) => {
          const oldQ = existingById.get(incomingQ.id)!;
          const oldCorrectIds = oldQ.options
            .filter((o) => o.isCorrect === true)
            .map((o) => o.id)
            .sort();
          const newCorrectIds = incomingQ.options
            .filter((o) => o.isCorrect === true)
            .map((o) => o.id)
            .sort();

          const correctKeyChanged =
            oldCorrectIds.length !== newCorrectIds.length ||
            oldCorrectIds.some((oid, idx) => oid !== newCorrectIds[idx]);
          const explanationChanged =
            (oldQ.explanation ?? '') !== (incomingQ.explanation ?? '');

          if (correctKeyChanged || explanationChanged) {
            keyOrExplanationChanged = true;
            return {
              ...incomingQ,
              version: (oldQ.version ?? 1) + 1,
            };
          }

          return {
            ...incomingQ,
            version: oldQ.version ?? 1,
          };
        });
      } else {
        if (quiz.status === QuizStatus.PUBLISHED) {
          this.assertValidQuestionsForPublish(normalized);
        }
        nextQuestions = normalized;
      }
    }

    const now = new Date().toISOString();
    const updated = await this.persistence.quizzes.updateById(quiz.id, {
      chapterId: dto.chapterId ?? quiz.chapterId,
      title: dto.title !== undefined ? dto.title.trim() : quiz.title,
      description:
        dto.description !== undefined ? dto.description : quiz.description,
      durationMin: nextDuration,
      openAt: nextOpenAt,
      closeAt: nextCloseAt,
      maxAttempts: nextMaxAttempts,
      shuffleQuestions: dto.shuffleQuestions ?? quiz.shuffleQuestions,
      shuffleOptions: dto.shuffleOptions ?? quiz.shuffleOptions,
      showAnswersPolicy: dto.showAnswersPolicy ?? quiz.showAnswersPolicy,
      questions: nextQuestions,
      updatedAt: now,
    });

    if (hasAttempts && keyOrExplanationChanged) {
      const submittedAttempts = existingAttempts.filter(
        (a) => a.status === AttemptStatus.DA_NOP,
      );
      for (const attempt of submittedAttempts) {
        const graded = this.gradeAnswers(nextQuestions, attempt.answers);
        await this.persistence.quizAttempts.updateById(attempt.id, {
          score: graded.score,
          updatedAt: now,
        });
      }

      await this.auditService.record({
        actorId: user.id,
        actorUsername: user.username,
        actorRole: user.role,
        action: AuditAction.QUIZ_KEY_UPDATED,
        targetType: 'quiz',
        targetId: quiz.id,
        oldValue: {
          questions: quiz.questions.map((q) => ({
            id: q.id,
            version: q.version,
            correctOptionIds: q.options
              .filter((o) => o.isCorrect === true)
              .map((o) => o.id),
            explanation: q.explanation ?? null,
          })),
        },
        newValue: {
          questions: nextQuestions.map((q) => ({
            id: q.id,
            version: q.version,
            correctOptionIds: q.options
              .filter((o) => o.isCorrect === true)
              .map((o) => o.id),
            explanation: q.explanation ?? null,
          })),
          regradedAttemptCount: submittedAttempts.length,
        },
        reason: dto.reason ?? null,
      });
    }

    return updated!;
  }

  async publish(id: string, user: PublicUser): Promise<QuizEntity> {
    const quiz = await this.findQuizOrThrow(id);
    const cls = await this.findClassOrThrow(quiz.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    this.assertValidQuestionsForPublish(quiz.questions);

    const updated = await this.persistence.quizzes.updateById(quiz.id, {
      status: QuizStatus.PUBLISHED,
      updatedAt: new Date().toISOString(),
    });
    return updated!;
  }

  importQuestions(dto: ImportQuestionsDto): ImportQuizQuestionsResultDto {
    const errors: { rowNumber: number; message: string }[] = [];
    const questions: QuizQuestionInputDto[] = [];

    for (let i = 0; i < (dto.rows ?? []).length; i += 1) {
      const row = dto.rows[i];
      const rowNumber = i + 1;

      const stem = typeof row?.stem === 'string' ? row.stem.trim() : '';
      if (!stem) {
        errors.push({
          rowNumber,
          message: 'Nội dung câu hỏi (stem) không được để trống.',
        });
        continue;
      }

      const rawOptions = Array.isArray(row.options) ? row.options : [];
      const nonEmptyOptions = rawOptions.filter(
        (o) => typeof o?.text === 'string' && o.text.trim().length > 0,
      );

      if (nonEmptyOptions.length < 2) {
        errors.push({
          rowNumber,
          message: 'Mỗi câu hỏi phải có ít nhất 2 đáp án hợp lệ.',
        });
        continue;
      }

      if (nonEmptyOptions.length !== rawOptions.length) {
        errors.push({
          rowNumber,
          message: 'Có đáp án bị bỏ trống nội dung.',
        });
        continue;
      }

      const correctCount = nonEmptyOptions.filter(
        (o) => o.isCorrect === true,
      ).length;
      if (correctCount !== 1) {
        errors.push({
          rowNumber,
          message: 'Mỗi câu hỏi phải có chính xác 1 đáp án đúng.',
        });
        continue;
      }

      questions.push({
        id: row.id?.trim() || `q-${randomUUID()}`,
        stem,
        options: nonEmptyOptions.map((o) => ({
          id: o.id?.trim() || `opt-${randomUUID()}`,
          text: o.text.trim(),
          isCorrect: o.isCorrect === true,
        })),
        ...(row.explanation !== undefined
          ? { explanation: row.explanation }
          : {}),
        ...(row.difficulty !== undefined ? { difficulty: row.difficulty } : {}),
        ...(row.topicTag !== undefined ? { topicTag: row.topicTag } : {}),
        ...(row.subjectCode !== undefined
          ? { subjectCode: row.subjectCode }
          : {}),
      });
    }

    return {
      validCount: questions.length,
      errorCount: errors.length,
      errors,
      questions,
    };
  }

  async duplicate(
    id: string,
    dto: DuplicateQuizDto,
    user: PublicUser,
  ): Promise<QuizEntity> {
    const sourceQuiz = await this.findQuizOrThrow(id);
    const sourceClass = await this.findClassOrThrow(sourceQuiz.classId);
    this.assertLecturerOrAdminOwner(sourceClass, user);

    const targetClass = await this.findClassOrThrow(dto.targetClassId);
    this.assertLecturerOrAdminOwner(targetClass, user);
    this.assertClassOpen(targetClass);

    const targetCourse = await this.findCourseOrThrow(targetClass.courseId);
    this.assertChapterExists(targetCourse, dto.targetChapterId);

    const now = new Date().toISOString();
    const clonedQuestions: QuizQuestionEntity[] = sourceQuiz.questions.map(
      (q) => ({
        id: `q-${randomUUID()}`,
        ...(q.bankQuestionId ? { bankQuestionId: q.bankQuestionId } : {}),
        subjectCode: targetCourse.subjectCode,
        ...(q.topicTag !== undefined ? { topicTag: q.topicTag } : {}),
        ...(q.difficulty !== undefined ? { difficulty: q.difficulty } : {}),
        stem: q.stem,
        options: q.options.map((opt) => ({
          id: `opt-${randomUUID()}`,
          text: opt.text,
          isCorrect: opt.isCorrect === true,
        })),
        ...(q.explanation !== undefined ? { explanation: q.explanation } : {}),
        version: 1,
      }),
    );

    const duplicated: QuizEntity = {
      id: `qz-${randomUUID()}`,
      classId: targetClass.id,
      chapterId: dto.targetChapterId,
      title: dto.title?.trim() || `${sourceQuiz.title} (Bản sao)`,
      ...(sourceQuiz.description !== undefined
        ? { description: sourceQuiz.description }
        : {}),
      status: QuizStatus.DRAFT,
      durationMin: sourceQuiz.durationMin,
      openAt: sourceQuiz.openAt,
      closeAt: sourceQuiz.closeAt,
      maxAttempts: sourceQuiz.maxAttempts,
      shuffleQuestions: sourceQuiz.shuffleQuestions,
      shuffleOptions: sourceQuiz.shuffleOptions,
      showAnswersPolicy: sourceQuiz.showAnswersPolicy,
      isLockedForClass: false,
      lockedStudentIds: [],
      extraAttemptGrants: [],
      questions: clonedQuestions,
      createdAt: now,
      updatedAt: now,
    };

    return this.persistence.quizzes.create(duplicated);
  }

  async grantExtraAttempt(
    id: string,
    dto: GrantAttemptDto,
    user: PublicUser,
  ): Promise<QuizEntity> {
    const quiz = await this.findQuizOrThrow(id);
    const cls = await this.findClassOrThrow(quiz.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    if (!Number.isInteger(dto.extraAttempts) || dto.extraAttempts < 1) {
      throw new BadRequestException({
        code: 'INVALID_EXTRA_ATTEMPTS',
        message: 'Số lượt cộng thêm phải là số nguyên lớn hơn hoặc bằng 1.',
      });
    }

    const enrollment = await this.persistence.enrollments.findOne({
      classId: cls.id,
      studentId: dto.studentId,
    });
    if (!enrollment) {
      throw new BadRequestException({
        code: 'STUDENT_NOT_ENROLLED',
        message: 'Sinh viên chưa được ghi danh vào lớp học này.',
      });
    }

    const now = new Date().toISOString();
    const grant: ExtraAttemptGrant = {
      studentId: dto.studentId,
      extraAttempts: dto.extraAttempts,
      grantedBy: user.id,
      grantedAt: now,
    };

    const updated = await this.persistence.quizzes.updateById(quiz.id, {
      extraAttemptGrants: [...quiz.extraAttemptGrants, grant],
      updatedAt: now,
    });
    return updated!;
  }

  /**
   * Updates whole-class or per-student lock state for a quiz and records an audit entry.
   */
  async updateLock(
    quizId: string,
    dto: UpdateQuizLockDto,
    actor: PublicUser,
  ): Promise<QuizListItemDto> {
    const quiz = await this.findQuizOrThrow(quizId);
    const cls = await this.findClassOrThrow(quiz.classId);
    this.assertLecturerOrAdminOwner(cls, actor);
    this.assertClassOpen(cls);

    const needsEnrollmentValidation =
      dto.lockedStudentIds !== undefined || dto.studentId !== undefined;
    if (needsEnrollmentValidation) {
      const enrollments = await this.persistence.enrollments.findMany({
        classId: cls.id,
      });
      const enrolledStudentIds = new Set(enrollments.map((e) => e.studentId));

      if (dto.lockedStudentIds !== undefined) {
        const hasInvalidStudent = dto.lockedStudentIds.some(
          (sid) => !enrolledStudentIds.has(sid),
        );
        if (hasInvalidStudent) {
          throw new BadRequestException({
            code: 'STUDENT_NOT_ENROLLED',
            message: 'Có sinh viên chưa được ghi danh vào lớp học này.',
          });
        }
      }

      if (dto.studentId !== undefined && !enrolledStudentIds.has(dto.studentId)) {
        throw new BadRequestException({
          code: 'STUDENT_NOT_ENROLLED',
          message: 'Sinh viên chưa được ghi danh vào lớp học này.',
        });
      }
    }

    const prevIsLockedForClass = Boolean(quiz.isLockedForClass);
    const prevLockedStudentIds = Array.from(
      new Set(quiz.lockedStudentIds ?? []),
    );

    const nextIsLockedForClass =
      dto.isLockedForClass !== undefined
        ? dto.isLockedForClass
        : prevIsLockedForClass;

    const nextLockedSet = new Set(
      dto.lockedStudentIds !== undefined
        ? dto.lockedStudentIds
        : prevLockedStudentIds,
    );

    if (dto.studentId !== undefined) {
      const shouldLock =
        dto.locked !== undefined ? dto.locked : !nextLockedSet.has(dto.studentId);
      if (shouldLock) {
        nextLockedSet.add(dto.studentId);
      } else {
        nextLockedSet.delete(dto.studentId);
      }
    }

    const nextLockedStudentIds = Array.from(nextLockedSet);
    const now = new Date().toISOString();

    const updated = await this.persistence.quizzes.updateById(quiz.id, {
      isLockedForClass: nextIsLockedForClass,
      lockedStudentIds: nextLockedStudentIds,
      updatedAt: now,
    });

    await this.auditService.record({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: AuditAction.QUIZ_LOCK_UPDATED,
      targetType: 'quiz',
      targetId: quiz.id,
      oldValue: {
        isLockedForClass: prevIsLockedForClass,
        lockedStudentIds: prevLockedStudentIds,
      },
      newValue: {
        isLockedForClass: nextIsLockedForClass,
        lockedStudentIds: nextLockedStudentIds,
      },
    });

    const [course, quizAttempts] = await Promise.all([
      this.persistence.courses.findById(cls.courseId),
      this.persistence.quizAttempts.findMany({ quizId: quiz.id }),
    ]);

    return this.buildQuizListItem(updated!, course ?? undefined, quizAttempts, actor);
  }

  async startAttempt(
    quizId: string,
    student: PublicUser,
  ): Promise<QuizAttemptRuntimeDto> {
    const quiz = await this.findQuizOrThrow(quizId);
    const cls = await this.findClassOrThrow(quiz.classId);
    await this.assertStudentEnrolled(cls.id, student.id);
    this.assertClassOpen(cls);

    if (quiz.status !== QuizStatus.PUBLISHED) {
      throw new BadRequestException({
        code: 'QUIZ_NOT_OPEN',
        message: 'Quiz chưa được xuất bản.',
      });
    }

    this.assertQuizNotLockedForStudent(quiz, student.id);

    const nowMs = Date.now();
    let studentAttempts = await this.persistence.quizAttempts.findMany({
      quizId: quiz.id,
      studentId: student.id,
    });

    // Lazily auto-submit any expired DangLam attempt before checking window or resume
    for (let i = 0; i < studentAttempts.length; i += 1) {
      if (studentAttempts[i].status === AttemptStatus.DANG_LAM) {
        studentAttempts[i] = await this.expireAttemptIfNeeded(
          studentAttempts[i],
          quiz,
          nowMs,
        );
      }
    }

    const openAtMs = Date.parse(quiz.openAt);
    const closeAtMs = Date.parse(quiz.closeAt);
    if (nowMs < openAtMs || nowMs >= closeAtMs) {
      throw new BadRequestException({
        code: 'QUIZ_NOT_OPEN',
        message: 'Quiz hiện chưa đến giờ mở hoặc đã hết hạn làm bài.',
      });
    }

    // Resume existing active DangLam attempt without consuming an extra turn (BR-14, BR-17, AC-04)
    const activeAttempt = studentAttempts.find(
      (a) => a.status === AttemptStatus.DANG_LAM,
    );
    if (activeAttempt) {
      return this.buildRuntimeDto(quiz, activeAttempt, nowMs, true);
    }

    // Enforce chapter video completion gate (BR-02..04)
    const course = await this.findCourseOrThrow(cls.courseId);
    const chapter = course.chapters.find((ch) => ch.id === quiz.chapterId);
    const chapterVideos = this.collectChapterVideos(chapter);
    const chapterVideoIds = new Set(chapterVideos.map((v) => v.id));
    const classProgress = await this.persistence.videoProgress.findMany({
      studentId: student.id,
      classId: cls.id,
    });
    const chapterProgress = classProgress.filter((p) =>
      chapterVideoIds.has(p.videoId),
    );
    const watchSummary = computeChapterWatchSummary(
      chapterVideos,
      chapterProgress,
    );

    if (!watchSummary.unlocked) {
      throw new ForbiddenException({
        code: 'VIDEO_GATE_LOCKED',
        message: `Bạn đã xem ${Math.round(watchSummary.percent)}%, cần tối thiểu 80%`,
      });
    }

    // Enforce attempt cap (AC-02)
    const allowedAttempts = this.computeAllowedAttempts(quiz, student.id);
    if (
      allowedAttempts !== null &&
      studentAttempts.length >= allowedAttempts
    ) {
      throw new BadRequestException({
        code: 'ATTEMPTS_EXHAUSTED',
        message: 'Bạn đã hết lượt làm bài cho Quiz này.',
      });
    }

    const maxAttemptNo = studentAttempts.reduce(
      (max, a) => Math.max(max, a.attemptNo),
      0,
    );
    const nowIso = new Date(nowMs).toISOString();
    const serverEndsAt = new Date(
      Math.min(nowMs + quiz.durationMin * 60_000, closeAtMs),
    ).toISOString();

    const createdAttempt = await this.persistence.quizAttempts.create({
      id: `qza-${randomUUID()}`,
      quizId: quiz.id,
      classId: cls.id,
      studentId: student.id,
      attemptNo: maxAttemptNo + 1,
      status: AttemptStatus.DANG_LAM,
      startedAt: nowIso,
      serverEndsAt,
      answers: [],
      score: null,
      updatedAt: nowIso,
    });

    return this.buildRuntimeDto(quiz, createdAttempt, nowMs, false);
  }

  async resumeAttempt(
    attemptId: string,
    student: PublicUser,
  ): Promise<QuizAttemptRuntimeDto> {
    const attempt = await this.findAttemptOrThrow(attemptId);
    this.assertAttemptOwner(attempt, student.id);
    const quiz = await this.findQuizOrThrow(attempt.quizId);
    this.assertQuizNotLockedForStudent(quiz, student.id);

    const nowMs = Date.now();
    const resolved = await this.expireAttemptIfNeeded(attempt, quiz, nowMs);

    return this.buildRuntimeDto(quiz, resolved, nowMs, true);
  }

  async saveAnswers(
    attemptId: string,
    dto: SaveAnswersDto,
    student: PublicUser,
    idempotencyKey?: string,
  ): Promise<SaveQuizAnswersResponseDto> {
    const attempt = await this.findAttemptOrThrow(attemptId);
    this.assertAttemptOwner(attempt, student.id);
    const quiz = await this.findQuizOrThrow(attempt.quizId);
    this.assertQuizNotLockedForStudent(quiz, student.id);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const effectiveKey = idempotencyKey?.trim() || dto.idempotencyKey?.trim();

    if (attempt.status === AttemptStatus.DA_NOP) {
      if (effectiveKey && attempt.lastIdempotencyKey === effectiveKey) {
        return {
          attemptId: attempt.id,
          savedAt: attempt.submittedAt ?? attempt.updatedAt,
          savedCount: attempt.answers.length,
          status: AttemptStatus.DA_NOP,
          remainingSec: 0,
          serverNow: nowIso,
          autoSubmitted: attempt.submitReason !== 'MANUAL',
        };
      }
      throw new BadRequestException({
        code: 'ATTEMPT_ALREADY_SUBMITTED',
        message: 'Lượt làm bài đã được nộp.',
      });
    }

    // Lazily auto-submit if server timer or quiz closeAt expired (BR-16)
    const effectiveEndMs = this.getEffectiveEndMs(attempt, quiz);
    if (nowMs >= effectiveEndMs) {
      const submitted = await this.expireAttemptIfNeeded(attempt, quiz, nowMs);
      return {
        attemptId: submitted.id,
        savedAt: submitted.submittedAt ?? submitted.updatedAt,
        savedCount: submitted.answers.length,
        status: submitted.status,
        remainingSec: 0,
        serverNow: nowIso,
        autoSubmitted: true,
      };
    }

    if (effectiveKey && attempt.lastIdempotencyKey === effectiveKey) {
      const remainingSec = Math.max(
        0,
        Math.floor((effectiveEndMs - nowMs) / 1000),
      );
      return {
        attemptId: attempt.id,
        savedAt: attempt.updatedAt,
        savedCount: attempt.answers.length,
        status: attempt.status,
        remainingSec,
        serverNow: nowIso,
        autoSubmitted: false,
      };
    }

    const mergedAnswers = this.mergeAnswers(
      quiz,
      attempt.answers,
      dto.answers,
      nowIso,
    );

    const updated = await this.persistence.quizAttempts.updateById(attempt.id, {
      answers: mergedAnswers,
      ...(effectiveKey ? { lastIdempotencyKey: effectiveKey } : {}),
      updatedAt: nowIso,
    });

    const saved = updated ?? { ...attempt, answers: mergedAnswers, updatedAt: nowIso };
    const remainingSec = Math.max(
      0,
      Math.floor((effectiveEndMs - nowMs) / 1000),
    );

    return {
      attemptId: saved.id,
      savedAt: nowIso,
      savedCount: saved.answers.length,
      status: saved.status,
      remainingSec,
      serverNow: nowIso,
      autoSubmitted: false,
    };
  }

  async submitAttempt(
    attemptId: string,
    dto: SubmitQuizDto,
    student: PublicUser,
    idempotencyKey?: string,
  ): Promise<QuizAttemptResultDetailDto> {
    const attempt = await this.findAttemptOrThrow(attemptId);
    this.assertAttemptOwner(attempt, student.id);
    const quiz = await this.findQuizOrThrow(attempt.quizId);
    this.assertQuizNotLockedForStudent(quiz, student.id);

    const effectiveKey = idempotencyKey?.trim() || dto.idempotencyKey?.trim();

    if (attempt.status === AttemptStatus.DA_NOP) {
      return this.buildAttemptResultDetail(quiz, attempt, true);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const closeAtMs = Date.parse(quiz.closeAt);
    const effectiveEndMs = this.getEffectiveEndMs(attempt, quiz);
    const isExpired = nowMs >= effectiveEndMs;

    const finalAnswers =
      !isExpired && dto.answers && dto.answers.length > 0
        ? this.mergeAnswers(quiz, attempt.answers, dto.answers, nowIso)
        : attempt.answers;

    const submitReason: 'MANUAL' | 'TIME_EXPIRED' | 'QUIZ_CLOSED' = !isExpired
      ? 'MANUAL'
      : nowMs >= closeAtMs
        ? 'QUIZ_CLOSED'
        : 'TIME_EXPIRED';

    const graded = this.gradeAnswers(quiz.questions, finalAnswers);

    const updated = await this.persistence.quizAttempts.updateById(attempt.id, {
      status: AttemptStatus.DA_NOP,
      submittedAt: nowIso,
      submitReason,
      answers: finalAnswers,
      score: graded.score,
      ...(effectiveKey ? { lastIdempotencyKey: effectiveKey } : {}),
      updatedAt: nowIso,
    });

    return this.buildAttemptResultDetail(quiz, updated!, true);
  }

  async getAttemptResult(
    attemptId: string,
    user: PublicUser,
  ): Promise<QuizAttemptResultDetailDto> {
    const attempt = await this.findAttemptOrThrow(attemptId);
    const quiz = await this.findQuizOrThrow(attempt.quizId);
    const cls = await this.findClassOrThrow(quiz.classId);

    if (user.role === UserRole.STUDENT) {
      this.assertAttemptOwner(attempt, user.id);
    } else if (user.role === UserRole.LECTURER) {
      this.assertLecturerOrAdminOwner(cls, user);
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem kết quả lượt làm bài này.',
      });
    }

    const resolved = await this.expireAttemptIfNeeded(
      attempt,
      quiz,
      Date.now(),
    );

    if (resolved.status !== AttemptStatus.DA_NOP) {
      throw new BadRequestException({
        code: 'ATTEMPT_NOT_SUBMITTED',
        message: 'Lượt làm bài chưa được nộp.',
      });
    }

    const isStudent = user.role === UserRole.STUDENT;
    return this.buildAttemptResultDetail(quiz, resolved, isStudent);
  }

  async getStudentQuizResults(
    quizId: string,
    student: PublicUser,
  ): Promise<StudentQuizResultsSummaryDto> {
    const quiz = await this.findQuizOrThrow(quizId);
    const cls = await this.findClassOrThrow(quiz.classId);
    await this.assertStudentEnrolled(cls.id, student.id);

    const nowMs = Date.now();
    const attempts = await this.persistence.quizAttempts.findMany({
      quizId: quiz.id,
      studentId: student.id,
    });

    for (let i = 0; i < attempts.length; i += 1) {
      attempts[i] = await this.expireAttemptIfNeeded(attempts[i], quiz, nowMs);
    }

    attempts.sort((a, b) => a.attemptNo - b.attemptNo);

    const bestScore = this.computeBestScore(attempts);
    const lockInfo = this.getQuizLockInfo(quiz, student);

    return {
      quizId: quiz.id,
      quizTitle: quiz.title,
      classId: quiz.classId,
      maxAttempts: quiz.maxAttempts,
      allowedAttempts: this.computeAllowedAttempts(quiz, student.id),
      attemptsUsed: attempts.length,
      bestScore,
      scorePercent: this.computeScorePercent(bestScore),
      passed: isQuizPassed(bestScore),
      isLockedForCurrentStudent: lockInfo.isLockedForCurrentStudent,
      lockReason: lockInfo.lockReason,
      canViewAnswers: this.canViewAnswers(quiz, nowMs),
      attempts,
    };
  }

  async autoSubmitExpiredAttempts(): Promise<number> {
    const activeAttempts = await this.persistence.quizAttempts.findMany({
      status: AttemptStatus.DANG_LAM,
    });
    if (activeAttempts.length === 0) {
      return 0;
    }

    const allQuizzes = await this.persistence.quizzes.findAll();
    const quizById = new Map(allQuizzes.map((q) => [q.id, q]));
    const nowMs = Date.now();
    let submittedCount = 0;

    for (const attempt of activeAttempts) {
      const quiz = quizById.get(attempt.quizId);
      if (!quiz) {
        continue;
      }
      const result = await this.expireAttemptIfNeeded(attempt, quiz, nowMs);
      if (result.status === AttemptStatus.DA_NOP) {
        submittedCount += 1;
      }
    }

    return submittedCount;
  }

  private async expireAttemptIfNeeded(
    attempt: QuizAttemptEntity,
    quiz: QuizEntity,
    nowMs: number,
  ): Promise<QuizAttemptEntity> {
    if (attempt.status !== AttemptStatus.DANG_LAM) {
      return attempt;
    }

    const effectiveEndMs = this.getEffectiveEndMs(attempt, quiz);
    if (nowMs < effectiveEndMs) {
      return attempt;
    }

    const closeAtMs = Date.parse(quiz.closeAt);
    const submitReason: 'TIME_EXPIRED' | 'QUIZ_CLOSED' =
      nowMs >= closeAtMs ? 'QUIZ_CLOSED' : 'TIME_EXPIRED';
    const graded = this.gradeAnswers(quiz.questions, attempt.answers);
    const nowIso = new Date(nowMs).toISOString();

    const updated = await this.persistence.quizAttempts.updateById(attempt.id, {
      status: AttemptStatus.DA_NOP,
      submittedAt: nowIso,
      submitReason,
      score: graded.score,
      updatedAt: nowIso,
    });

    return updated ?? attempt;
  }

  private getEffectiveEndMs(
    attempt: QuizAttemptEntity,
    quiz: QuizEntity,
  ): number {
    const serverEndsMs = Date.parse(attempt.serverEndsAt);
    const closeAtMs = Date.parse(quiz.closeAt);
    return Math.min(serverEndsMs, closeAtMs);
  }

  private buildRuntimeDto(
    quiz: QuizEntity,
    attempt: QuizAttemptEntity,
    nowMs: number,
    resumed: boolean,
  ): QuizAttemptRuntimeDto {
    const effectiveEndMs = this.getEffectiveEndMs(attempt, quiz);
    const remainingSec =
      attempt.status === AttemptStatus.DA_NOP
        ? 0
        : Math.max(0, Math.floor((effectiveEndMs - nowMs) / 1000));

    return {
      attempt,
      quizTitle: quiz.title,
      durationMin: quiz.durationMin,
      serverNow: new Date(nowMs).toISOString(),
      remainingSec,
      questions: this.sanitizeQuestions(
        quiz.questions,
        quiz.shuffleQuestions,
        quiz.shuffleOptions,
      ),
      resumed,
    };
  }

  private async buildAttemptResultDetail(
    quiz: QuizEntity,
    attempt: QuizAttemptEntity,
    respectAnswerPolicy: boolean,
  ): Promise<QuizAttemptResultDetailDto> {
    const nowMs = Date.now();
    const graded = this.gradeAnswers(quiz.questions, attempt.answers);
    const score =
      typeof attempt.score === 'number' ? attempt.score : graded.score;

    const studentAttempts = await this.persistence.quizAttempts.findMany({
      quizId: quiz.id,
      studentId: attempt.studentId,
    });
    const bestScore = this.computeBestScore(studentAttempts) ?? score;
    const canView = respectAnswerPolicy
      ? this.canViewAnswers(quiz, nowMs)
      : true;

    const detail: QuizAttemptResultDetailDto = {
      attempt,
      quizTitle: quiz.title,
      totalQuestions: quiz.questions.length,
      correctCount: graded.correctCount,
      score,
      scorePercent: this.computeScorePercent(score) ?? 0,
      passed: isQuizPassed(score),
      bestScore,
      canViewAnswers: canView,
    };

    if (canView) {
      const selectedByQuestion = new Map(
        attempt.answers.map((a) => [a.questionId, a.optionId]),
      );
      const questionBreakdown: QuizQuestionResultBreakdown[] =
        quiz.questions.map((q) => {
          const selectedOptionId = selectedByQuestion.get(q.id) ?? null;
          const correctOption = q.options.find((o) => o.isCorrect === true);
          const correctOptionId = correctOption?.id ?? '';
          return {
            questionId: q.id,
            stem: q.stem,
            options: q.options.map((o) => ({ id: o.id, text: o.text })),
            selectedOptionId,
            correctOptionId,
            isCorrect:
              Boolean(correctOptionId) && selectedOptionId === correctOptionId,
            ...(q.explanation !== undefined
              ? { explanation: q.explanation }
              : {}),
          };
        });
      detail.questionBreakdown = questionBreakdown;
    }

    return detail;
  }

  private mergeAnswers(
    quiz: QuizEntity,
    existingAnswers: readonly QuizAnswerEntry[],
    incomingAnswers: readonly SaveQuizAnswerItemDto[],
    nowIso: string,
  ): QuizAnswerEntry[] {
    const validOptionsByQuestion = new Map<string, Set<string>>();
    for (const q of quiz.questions) {
      validOptionsByQuestion.set(
        q.id,
        new Set(q.options.map((o) => o.id)),
      );
    }

    const answerByQuestion = new Map<string, QuizAnswerEntry>();
    for (const entry of existingAnswers) {
      answerByQuestion.set(entry.questionId, entry);
    }

    for (const item of incomingAnswers) {
      const validOptions = validOptionsByQuestion.get(item.questionId);
      if (!validOptions || !validOptions.has(item.optionId)) {
        throw new BadRequestException({
          code: 'INVALID_ANSWER_OPTION',
          message: 'Câu hỏi hoặc đáp án không thuộc Quiz này.',
        });
      }
      answerByQuestion.set(item.questionId, {
        questionId: item.questionId,
        optionId: item.optionId,
        savedAt: nowIso,
      });
    }

    return Array.from(answerByQuestion.values());
  }

  private gradeAnswers(
    questions: readonly QuizQuestionEntity[],
    answers: readonly QuizAnswerEntry[],
  ): { correctCount: number; score: number } {
    const totalQuestions = questions.length;
    if (totalQuestions === 0) {
      return { correctCount: 0, score: 0 };
    }

    const selectedByQuestion = new Map(
      answers.map((a) => [a.questionId, a.optionId]),
    );
    let correctCount = 0;

    for (const q of questions) {
      const correctOption = q.options.find((o) => o.isCorrect === true);
      if (!correctOption) {
        continue;
      }
      if (selectedByQuestion.get(q.id) === correctOption.id) {
        correctCount += 1;
      }
    }

    // BR-18: 0-10 scale rounded to 2 decimal places
    const score = Math.round((correctCount / totalQuestions) * 1000) / 100;
    return { correctCount, score };
  }

  private canViewAnswers(quiz: QuizEntity, nowMs: number): boolean {
    if (quiz.showAnswersPolicy === 'AFTER_SUBMIT') {
      return true;
    }
    if (quiz.showAnswersPolicy === 'AFTER_CLOSE') {
      return nowMs >= Date.parse(quiz.closeAt);
    }
    return false;
  }

  private computeAllowedAttempts(
    quiz: QuizEntity,
    studentId: string,
  ): number | null {
    if (quiz.maxAttempts === null) {
      return null;
    }
    const extra = quiz.extraAttemptGrants
      .filter((g) => g.studentId === studentId)
      .reduce((sum, g) => sum + g.extraAttempts, 0);
    return quiz.maxAttempts + extra;
  }

  private computeScorePercent(score: number | null | undefined): number | null {
    if (score === null || score === undefined || !Number.isFinite(score)) {
      return null;
    }
    return Math.round(score * 10 * 100) / 100;
  }

  private getQuizLockInfo(
    quiz: QuizEntity,
    user: PublicUser,
  ): { isLockedForCurrentStudent: boolean; lockReason: string | null } {
    if (user.role !== UserRole.STUDENT) {
      return { isLockedForCurrentStudent: false, lockReason: null };
    }
    if (quiz.isLockedForClass) {
      return {
        isLockedForCurrentStudent: true,
        lockReason: 'Giảng viên đang khóa bài kiểm tra này cho cả lớp.',
      };
    }
    if ((quiz.lockedStudentIds ?? []).includes(user.id)) {
      return {
        isLockedForCurrentStudent: true,
        lockReason:
          'Giảng viên đã khóa quyền làm bài kiểm tra này đối với bạn.',
      };
    }
    return { isLockedForCurrentStudent: false, lockReason: null };
  }

  private assertQuizNotLockedForStudent(
    quiz: QuizEntity,
    studentId: string,
  ): void {
    if (quiz.isLockedForClass) {
      throw new ForbiddenException({
        code: 'QUIZ_LOCKED_BY_LECTURER',
        message: 'Giảng viên đang khóa bài kiểm tra này cho cả lớp.',
      });
    }
    if ((quiz.lockedStudentIds ?? []).includes(studentId)) {
      throw new ForbiddenException({
        code: 'QUIZ_LOCKED_FOR_STUDENT',
        message: 'Giảng viên đã khóa quyền làm bài kiểm tra này đối với bạn.',
      });
    }
  }

  private buildQuizListItem(
    quiz: QuizEntity,
    course: CourseEntity | undefined,
    quizAttempts: readonly QuizAttemptEntity[],
    user: PublicUser,
    studentVideoProgress: readonly VideoProgressEntity[] = [],
  ): QuizListItemDto {
    const chapter = course?.chapters.find((ch) => ch.id === quiz.chapterId);
    const canSeeLockedStudents =
      user.role === UserRole.ADMIN ||
      user.role === UserRole.LECTURER ||
      user.role === UserRole.ACADEMIC_STAFF;
    const lockInfo = this.getQuizLockInfo(quiz, user);

    const item: QuizListItemDto = {
      id: quiz.id,
      classId: quiz.classId,
      chapterId: quiz.chapterId,
      chapterTitle: chapter?.title ?? '',
      title: quiz.title,
      description: quiz.description,
      status: quiz.status,
      durationMin: quiz.durationMin,
      openAt: quiz.openAt,
      closeAt: quiz.closeAt,
      maxAttempts: quiz.maxAttempts,
      shuffleQuestions: quiz.shuffleQuestions,
      shuffleOptions: quiz.shuffleOptions,
      showAnswersPolicy: quiz.showAnswersPolicy,
      isLockedForClass: Boolean(quiz.isLockedForClass),
      ...(canSeeLockedStudents
        ? { lockedStudentIds: [...(quiz.lockedStudentIds ?? [])] }
        : {}),
      isLockedForCurrentStudent: lockInfo.isLockedForCurrentStudent,
      lockReason: lockInfo.lockReason,
      questionCount: quiz.questions.length,
      attemptCountTotal: quizAttempts.length,
    };

    if (user.role === UserRole.STUDENT) {
      const myAttempts = quizAttempts.filter((a) => a.studentId === user.id);
      const activeAttempt = myAttempts.find(
        (a) => a.status === AttemptStatus.DANG_LAM,
      );
      const chapterVideos = this.collectChapterVideos(chapter);
      const videoIds = new Set(chapterVideos.map((v) => v.id));
      const classChapterProgress = studentVideoProgress.filter(
        (p) => p.classId === quiz.classId && videoIds.has(p.videoId),
      );
      const watchSummary = computeChapterWatchSummary(
        chapterVideos,
        classChapterProgress,
      );
      const bestScore = this.computeBestScore(myAttempts);

      item.attemptsUsed = myAttempts.length;
      item.allowedAttempts = this.computeAllowedAttempts(quiz, user.id);
      item.bestScore = bestScore;
      item.scorePercent = this.computeScorePercent(bestScore);
      item.passed = isQuizPassed(bestScore);
      item.activeAttemptId = activeAttempt?.id ?? null;
      item.chapterVideoPercent = watchSummary.percent;
      item.videoGateUnlocked = watchSummary.unlocked;
      item.bypassedNoVideo = chapterVideos.length === 0;
    }

    return item;
  }

  private computeBestScore(
    attempts: readonly QuizAttemptEntity[],
  ): number | null {
    const scores = attempts
      .filter(
        (a) =>
          a.status === AttemptStatus.DA_NOP && typeof a.score === 'number',
      )
      .map((a) => a.score as number);

    if (scores.length === 0) {
      return null;
    }
    return Math.max(...scores);
  }

  private collectChapterVideos(chapter?: ChapterEntity): VideoItem[] {
    if (!chapter) {
      return [];
    }
    return chapter.lessons.flatMap((lesson) => lesson.videos ?? []);
  }

  private normalizeQuestions(
    inputs: readonly QuizQuestionInputDto[],
    defaultSubjectCode: string,
    existingById?: Map<string, QuizQuestionEntity>,
  ): QuizQuestionEntity[] {
    return inputs.map((q) => {
      const existingQ = q.id ? existingById?.get(q.id) : undefined;
      const options: QuizOptionEntity[] = (q.options ?? []).map((opt) => ({
        id: opt.id?.trim() || `opt-${randomUUID()}`,
        text: opt.text.trim(),
        isCorrect: opt.isCorrect === true,
      }));

      return {
        id: q.id?.trim() || `q-${randomUUID()}`,
        subjectCode: q.subjectCode?.trim() || defaultSubjectCode,
        ...(q.topicTag !== undefined ? { topicTag: q.topicTag } : {}),
        ...(q.difficulty !== undefined ? { difficulty: q.difficulty } : {}),
        stem: q.stem.trim(),
        options,
        ...(q.explanation !== undefined ? { explanation: q.explanation } : {}),
        version: existingQ?.version ?? 1,
      };
    });
  }

  private assertValidQuestionsForPublish(
    questions: readonly QuizQuestionEntity[],
  ): void {
    if (!questions || questions.length < 1) {
      throw new BadRequestException({
        code: 'QUIZ_EMPTY_QUESTIONS',
        message: 'Quiz phải có ít nhất 1 câu hỏi trước khi xuất bản.',
      });
    }

    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.stem || q.stem.trim().length === 0) {
        throw new BadRequestException({
          code: 'INVALID_QUESTION_STEM',
          message: `Câu hỏi #${i + 1} không được để trống nội dung.`,
        });
      }
      if (!q.options || q.options.length < 2) {
        throw new BadRequestException({
          code: 'INVALID_QUESTION_OPTIONS',
          message: `Câu hỏi #${i + 1} phải có ít nhất 2 đáp án.`,
        });
      }
      if (q.options.some((o) => !o.text || o.text.trim().length === 0)) {
        throw new BadRequestException({
          code: 'INVALID_QUESTION_OPTIONS',
          message: `Câu hỏi #${i + 1} có đáp án bị bỏ trống.`,
        });
      }
      const correctCount = q.options.filter(
        (o) => o.isCorrect === true,
      ).length;
      if (correctCount !== 1) {
        throw new BadRequestException({
          code: 'INVALID_QUESTION_CORRECT_OPTION',
          message: `Câu hỏi #${i + 1} phải có chính xác 1 đáp án đúng.`,
        });
      }
    }
  }

  private validateWindowAndDuration(
    openAt: string,
    closeAt: string,
    durationMin: number,
  ): void {
    const openMs = Date.parse(openAt);
    const closeMs = Date.parse(closeAt);
    if (!Number.isFinite(openMs) || !Number.isFinite(closeMs)) {
      throw new BadRequestException({
        code: 'INVALID_QUIZ_WINDOW',
        message: 'Thời gian mở hoặc đóng Quiz không hợp lệ.',
      });
    }
    if (openMs >= closeMs) {
      throw new BadRequestException({
        code: 'INVALID_QUIZ_WINDOW',
        message: 'Thời gian mở Quiz phải nhỏ hơn thời gian đóng Quiz.',
      });
    }
    if (!Number.isInteger(durationMin) || durationMin < 1) {
      throw new BadRequestException({
        code: 'INVALID_DURATION',
        message: 'Thời gian làm bài tối thiểu là 1 phút.',
      });
    }
  }

  private validateMaxAttempts(value: number | null): number | null {
    if (value === null) {
      return null;
    }
    if (!Number.isInteger(value) || value < 1) {
      throw new BadRequestException({
        code: 'INVALID_MAX_ATTEMPTS',
        message: 'Số lượt làm bài tối đa phải là số nguyên >= 1 hoặc null.',
      });
    }
    return value;
  }

  private shuffleArray<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  private async findQuizOrThrow(id: string): Promise<QuizEntity> {
    const quiz = await this.persistence.quizzes.findById(id);
    if (!quiz) {
      throw new NotFoundException({
        code: 'QUIZ_NOT_FOUND',
        message: 'Không tìm thấy Quiz.',
      });
    }
    return quiz;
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

  private async findCourseOrThrow(courseId: string): Promise<CourseEntity> {
    const course = await this.persistence.courses.findById(courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học của lớp.',
      });
    }
    return course;
  }

  private async findAttemptOrThrow(
    attemptId: string,
  ): Promise<QuizAttemptEntity> {
    const attempt = await this.persistence.quizAttempts.findById(attemptId);
    if (!attempt) {
      throw new NotFoundException({
        code: 'ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy lượt làm bài.',
      });
    }
    return attempt;
  }

  private assertChapterExists(course: CourseEntity, chapterId: string): void {
    const exists = course.chapters.some((ch) => ch.id === chapterId);
    if (!exists) {
      throw new BadRequestException({
        code: 'CHAPTER_NOT_FOUND',
        message: 'Chương học không thuộc khóa học của lớp này.',
      });
    }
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

  private async assertStudentEnrolled(
    classId: string,
    studentId: string,
  ): Promise<void> {
    const enrollment = await this.persistence.enrollments.findOne({
      classId,
      studentId,
    });
    if (!enrollment) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn chưa được ghi danh vào lớp học này.',
      });
    }
  }

  private assertAttemptOwner(
    attempt: QuizAttemptEntity,
    studentId: string,
  ): void {
    if (attempt.studentId !== studentId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền truy cập lượt làm bài của sinh viên khác.',
      });
    }
  }

  private canAccessClassInList(
    cls: ClassEntity,
    user: PublicUser,
    enrolledClassIds: Set<string>,
  ): boolean {
    if (
      user.role === UserRole.ADMIN ||
      user.role === UserRole.ACADEMIC_STAFF ||
      user.role === UserRole.CONTENT_MANAGER
    ) {
      return true;
    }
    if (user.role === UserRole.LECTURER) {
      return cls.lecturerId === user.id;
    }
    if (user.role === UserRole.STUDENT) {
      return enrolledClassIds.has(cls.id);
    }
    return false;
  }

  private assertClassListAccess(
    cls: ClassEntity,
    user: PublicUser,
    enrolledClassIds: Set<string>,
  ): void {
    if (!this.canAccessClassInList(cls, user, enrolledClassIds)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem danh sách Quiz của lớp học này.',
      });
    }
  }
}
