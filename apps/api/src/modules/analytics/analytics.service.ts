import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AssignmentEntity,
  AttemptStatus,
  AuditAction,
  type ChapterEntity,
  type ChapterProgressSummaryDto,
  type ClassClosurePreviewDto,
  type ClassEntity,
  type ClassMonitorResponseDto,
  ClassStatus,
  type ClassWithDetailsDto,
  type ClosureBlockerDto,
  type CourseEntity,
  type EnrollmentEntity,
  type GradebookColumnDto,
  type GradebookRowDto,
  type LecturerStudentProgressDetailDto,
  type PublicUser,
  type QuizAttemptEntity,
  type QuizEntity,
  QuizStatus,
  type ScoreDistributionBucketDto,
  type StudentAssignmentScoreItemDto,
  type StudentCourseDashboardItemDto,
  type StudentDashboardResponseDto,
  type StudentPendingItemDto,
  type StudentQuizScoreItemDto,
  type SubmissionEntity,
  SubmissionStatus,
  type UserEntity,
  UserRole,
  type VideoItem,
  type VideoProgressDetailDto,
  type VideoProgressEntity,
} from '@lms/shared';
import * as ExcelJS from 'exceljs';
import {
  computeChapterWatchSummary,
  mergeWatchedIntervals,
} from '../../common/utils/video-intervals.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';

const PROVISIONAL_DISCLAIMER =
  'Điểm trung bình tạm tính không phải điểm học phần chính thức.';

const SCORE_BUCKET_DEFS: readonly Omit<ScoreDistributionBucketDto, 'count'>[] = [
  { label: '0–4', min: 0, max: 4 },
  { label: '4–5.5', min: 4, max: 5.5 },
  { label: '5.5–7', min: 5.5, max: 7 },
  { label: '7–8.5', min: 7, max: 8.5 },
  { label: '8.5–10', min: 8.5, max: 10 },
];

interface ClassAnalyticsContext {
  cls: ClassEntity;
  course: CourseEntity;
  lecturer: UserEntity | undefined;
  enrollments: EnrollmentEntity[];
  enrolledStudents: UserEntity[];
  classProgress: VideoProgressEntity[];
  publishedQuizzes: QuizEntity[];
  quizAttempts: QuizAttemptEntity[];
  assignments: AssignmentEntity[];
  submissions: SubmissionEntity[];
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly auditService: AuditService,
  ) {}

  /** Aggregates student learning progress, scores, pending tasks, and provisional GPA (UC14, BR-22, BR-26). */
  async getStudentDashboard(
    student: PublicUser,
  ): Promise<StudentDashboardResponseDto> {
    const [
      enrollments,
      classes,
      courses,
      users,
      studentProgress,
      allQuizzes,
      studentAttempts,
      allAssignments,
      studentSubmissions,
    ] = await Promise.all([
      this.persistence.enrollments.findMany({ studentId: student.id }),
      this.persistence.classes.findAll(),
      this.persistence.courses.findAll(),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ studentId: student.id }),
      this.persistence.quizzes.findAll(),
      this.persistence.quizAttempts.findMany({ studentId: student.id }),
      this.persistence.assignments.findAll(),
      this.persistence.submissions.findMany({ studentId: student.id }),
    ]);

    const classById = new Map(classes.map((c) => [c.id, c]));
    const courseById = new Map(courses.map((c) => [c.id, c]));
    const userById = new Map(users.map((u) => [u.id, u]));

    const progressByClass = this.groupBy(studentProgress, (p) => p.classId);
    const quizzesByClass = this.groupBy(
      allQuizzes.filter((q) => q.status === QuizStatus.PUBLISHED),
      (q) => q.classId,
    );
    const attemptsByQuiz = this.groupBy(studentAttempts, (a) => a.quizId);
    const assignmentsByClass = this.groupBy(allAssignments, (a) => a.classId);
    const submissionByAssignment = new Map(
      studentSubmissions.map((s) => [s.assignmentId, s]),
    );

    const nowMs = Date.now();
    const courseItems: StudentCourseDashboardItemDto[] = [];

    for (const enrollment of enrollments) {
      const cls = classById.get(enrollment.classId);
      if (!cls) {
        continue;
      }
      const course = courseById.get(cls.courseId);
      if (!course) {
        continue;
      }

      const lecturer = userById.get(cls.lecturerId);
      const classProgress = progressByClass.get(cls.id) ?? [];
      const chapters = this.buildCourseChapterSummaries(course, classProgress);
      const overallVideoPercent = computeChapterWatchSummary(
        this.collectCourseVideos(course),
        classProgress,
      ).percent;

      const classQuizzes = [...(quizzesByClass.get(cls.id) ?? [])].sort((a, b) =>
        a.openAt.localeCompare(b.openAt),
      );
      const classAssignments = [...(assignmentsByClass.get(cls.id) ?? [])].sort(
        (a, b) => a.deadline.localeCompare(b.deadline),
      );

      const pendingItems: StudentPendingItemDto[] = [];

      const quizzes: StudentQuizScoreItemDto[] = classQuizzes.map((quiz) => {
        const myAttempts = attemptsByQuiz.get(quiz.id) ?? [];
        const { bestScore, submittedCount } =
          this.computeQuizBestScore(myAttempts);

        if (submittedCount === 0 && this.isQuizOpen(quiz, cls, nowMs)) {
          pendingItems.push({
            type: 'QUIZ',
            id: quiz.id,
            title: quiz.title,
            dueAt: quiz.closeAt,
            chapterId: quiz.chapterId,
          });
        }

        return {
          quizId: quiz.id,
          title: quiz.title,
          chapterId: quiz.chapterId,
          attemptsUsed: myAttempts.length,
          bestScore,
        };
      });

      const assignments: StudentAssignmentScoreItemDto[] = classAssignments.map(
        (assignment) => {
          const submission = submissionByAssignment.get(assignment.id) ?? null;
          const status = this.computeSubmissionStatus(
            submission,
            assignment.deadline,
            nowMs,
          );
          const isPublished = Boolean(submission?.isPublished);

          // BR-22: mask unpublished grades/absent status from student
          const isAbsent = isPublished ? Boolean(submission?.isAbsent) : false;
          const score =
            isPublished && !isAbsent ? (submission?.score ?? null) : null;

          if (
            !submission?.submittedAt &&
            !isPublished &&
            this.isAssignmentOpen(assignment, cls, nowMs)
          ) {
            pendingItems.push({
              type: 'ASSIGNMENT',
              id: assignment.id,
              title: assignment.title,
              dueAt: assignment.deadline,
              ...(assignment.chapterId
                ? { chapterId: assignment.chapterId }
                : {}),
            });
          }

          return {
            assignmentId: assignment.id,
            title: assignment.title,
            deadline: assignment.deadline,
            status,
            score,
            isAbsent,
            isPublished,
          };
        },
      );

      const provisionalAverage = this.computeProvisionalAverage(
        quizzes.map((q) => q.bestScore),
        assignments,
      );

      courseItems.push({
        classId: cls.id,
        classCode: cls.code,
        className: cls.name,
        courseTitle: course.title,
        lecturerName: lecturer?.fullName ?? '',
        classStatus: cls.status,
        overallVideoPercent,
        chapters,
        quizzes,
        assignments,
        pendingItems,
        provisionalAverage,
        isOfficial: false,
      });
    }

    courseItems.sort((a, b) => a.classCode.localeCompare(b.classCode));

    const averageVideoPercent =
      courseItems.length > 0
        ? this.roundToTwo(
            courseItems.reduce((sum, c) => sum + c.overallVideoPercent, 0) /
              courseItems.length,
          )
        : 0;

    const totalPendingItems = courseItems.reduce(
      (sum, c) => sum + c.pendingItems.length,
      0,
    );

    const validCourseAverages = courseItems
      .map((c) => c.provisionalAverage)
      .filter((v): v is number => v !== null);

    return {
      studentId: student.id,
      ...(student.studentCode ? { studentCode: student.studentCode } : {}),
      fullName: student.fullName,
      totalClasses: courseItems.length,
      averageVideoPercent,
      totalPendingItems,
      overallProvisionalAverage: this.computeMean(validCourseAverages),
      disclaimer: PROVISIONAL_DISCLAIMER,
      courses: courseItems,
    };
  }

  /** Builds per-student monitoring metrics and score distribution for a class (UC15, BR-01). */
  async getClassMonitor(
    classId: string,
    user: PublicUser,
  ): Promise<ClassMonitorResponseDto> {
    const ctx = await this.loadClassAnalyticsContext(
      classId,
      user,
      'Bạn không có quyền xem thống kê lớp học này.',
    );

    const allVideos = this.collectCourseVideos(ctx.course);
    const progressByStudent = this.groupBy(
      ctx.classProgress,
      (p) => p.studentId,
    );
    const attemptsByQuizAndStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => `${a.quizId}::${a.studentId}`,
    );
    const submissionsByAssignmentAndStudent = new Map(
      ctx.submissions.map((s) => [`${s.assignmentId}::${s.studentId}`, s]),
    );

    const nowMs = Date.now();

    const students: LecturerStudentProgressDetailDto[] =
      ctx.enrolledStudents.map((student) => {
        const studentProgress = progressByStudent.get(student.id) ?? [];
        const chapters = this.buildCourseChapterSummaries(
          ctx.course,
          studentProgress,
        );
        const overallVideoPercent = computeChapterWatchSummary(
          allVideos,
          studentProgress,
        ).percent;

        let pendingCount = 0;

        const quizScores = ctx.publishedQuizzes.map((quiz) => {
          const attempts =
            attemptsByQuizAndStudent.get(`${quiz.id}::${student.id}`) ?? [];
          const { bestScore, submittedCount } =
            this.computeQuizBestScore(attempts);

          if (submittedCount === 0 && this.isQuizOpen(quiz, ctx.cls, nowMs)) {
            pendingCount += 1;
          }

          return {
            quizId: quiz.id,
            title: quiz.title,
            bestScore,
          };
        });

        const assignmentScores = ctx.assignments.map((assignment) => {
          const sub =
            submissionsByAssignmentAndStudent.get(
              `${assignment.id}::${student.id}`,
            ) ?? null;
          const status = this.computeSubmissionStatus(
            sub,
            assignment.deadline,
            nowMs,
          );
          const isPublished = Boolean(sub?.isPublished);
          const isAbsent = Boolean(sub?.isAbsent);
          const score = isAbsent ? null : (sub?.score ?? null);

          if (
            !sub?.submittedAt &&
            !isPublished &&
            this.isAssignmentOpen(assignment, ctx.cls, nowMs)
          ) {
            pendingCount += 1;
          }

          return {
            assignmentId: assignment.id,
            title: assignment.title,
            score,
            isAbsent,
            isPublished,
            status,
          };
        });

        const provisionalAverage = this.computeProvisionalAverage(
          quizScores.map((q) => q.bestScore),
          assignmentScores,
        );

        return {
          studentId: student.id,
          studentCode: student.studentCode ?? student.username,
          fullName: student.fullName,
          email: student.email,
          overallVideoPercent,
          chaptersUnlocked: chapters.filter((c) => c.quizUnlocked).length,
          totalChapters: chapters.length,
          quizScores,
          assignmentScores,
          pendingCount,
          provisionalAverage,
        };
      });

    const averageVideoPercent =
      students.length > 0
        ? this.roundToTwo(
            students.reduce((sum, s) => sum + s.overallVideoPercent, 0) /
              students.length,
          )
        : 0;

    const studentAverages = students
      .map((s) => s.provisionalAverage)
      .filter((v): v is number => v !== null);

    const scoreDistribution = this.buildScoreDistribution(studentAverages);

    return {
      classInfo: this.buildClassWithDetails(
        ctx.cls,
        ctx.course,
        ctx.lecturer,
        ctx.enrollments.length,
      ),
      totalStudents: students.length,
      averageVideoPercent,
      averageProvisionalScore: this.computeMean(studentAverages),
      scoreDistribution,
      students,
    };
  }

  /** Evaluates class closure eligibility (BR-24) and constructs the gradebook preview (UC16). */
  async getClosurePreview(
    classId: string,
    user: PublicUser,
  ): Promise<ClassClosurePreviewDto> {
    const ctx = await this.loadClassAnalyticsContext(
      classId,
      user,
      'Bạn không có quyền kiểm tra điều kiện đóng lớp này.',
    );

    const alreadyClosed = ctx.cls.status === ClassStatus.CLOSED;
    const nowMs = Date.now();
    const allVideos = this.collectCourseVideos(ctx.course);

    const progressByStudent = this.groupBy(
      ctx.classProgress,
      (p) => p.studentId,
    );
    const attemptsByQuizAndStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => `${a.quizId}::${a.studentId}`,
    );
    const submissionsByAssignmentAndStudent = new Map(
      ctx.submissions.map((s) => [`${s.assignmentId}::${s.studentId}`, s]),
    );

    const columns: GradebookColumnDto[] = [
      ...ctx.publishedQuizzes.map((q) => ({
        id: q.id,
        type: 'QUIZ' as const,
        title: q.title,
      })),
      ...ctx.assignments.map((a) => ({
        id: a.id,
        type: 'ASSIGNMENT' as const,
        title: a.title,
      })),
    ];

    const blockers: ClosureBlockerDto[] = [];
    const rows: GradebookRowDto[] = [];

    for (const student of ctx.enrolledStudents) {
      const studentCode = student.studentCode ?? student.username;
      const studentProgress = progressByStudent.get(student.id) ?? [];
      const videoPercent = computeChapterWatchSummary(
        allVideos,
        studentProgress,
      ).percent;

      const scores: Record<string, number | 'Vắng' | null> = {};
      const quizResolvedScores: (number | null)[] = [];
      const publishedAssignmentItems: {
        isPublished: boolean;
        isAbsent: boolean;
        score: number | null;
      }[] = [];

      for (const quiz of ctx.publishedQuizzes) {
        const attempts =
          attemptsByQuizAndStudent.get(`${quiz.id}::${student.id}`) ?? [];
        const { bestScore, submittedCount } =
          this.computeQuizBestScore(attempts);

        if (submittedCount > 0 && bestScore !== null) {
          scores[quiz.id] = bestScore;
          quizResolvedScores.push(bestScore);
        } else {
          const closeMs = Date.parse(quiz.closeAt);
          if (Number.isFinite(closeMs) && nowMs >= closeMs) {
            // Auto-resolve closed quiz with 0 DaNop attempts as 0
            scores[quiz.id] = 0;
            quizResolvedScores.push(0);
          } else {
            scores[quiz.id] = null;
            quizResolvedScores.push(null);
            blockers.push({
              studentId: student.id,
              studentCode,
              fullName: student.fullName,
              itemType: 'QUIZ',
              itemId: quiz.id,
              itemTitle: quiz.title,
              reason: 'Sinh viên chưa hoàn thành Quiz (Quiz còn đang mở)',
            });
          }
        }
      }

      for (const assignment of ctx.assignments) {
        const sub =
          submissionsByAssignmentAndStudent.get(
            `${assignment.id}::${student.id}`,
          ) ?? null;

        const hasGradeOrAbsent = Boolean(
          sub &&
            ((sub.score !== null && sub.score !== undefined) ||
              sub.isAbsent === true),
        );

        if (!hasGradeOrAbsent) {
          scores[assignment.id] = null;
          blockers.push({
            studentId: student.id,
            studentCode,
            fullName: student.fullName,
            itemType: 'ASSIGNMENT',
            itemId: assignment.id,
            itemTitle: assignment.title,
            reason: 'Thiếu điểm bài tập (chưa chấm hoặc chưa đánh dấu Vắng)',
          });
        } else if (!sub!.isPublished) {
          scores[assignment.id] = null;
          blockers.push({
            studentId: student.id,
            studentCode,
            fullName: student.fullName,
            itemType: 'ASSIGNMENT',
            itemId: assignment.id,
            itemTitle: assignment.title,
            reason: 'Điểm bài tập chưa công bố',
          });
        } else {
          const value = sub!.isAbsent ? 'Vắng' : (sub!.score ?? null);
          scores[assignment.id] = value;
          publishedAssignmentItems.push({
            isPublished: true,
            isAbsent: Boolean(sub!.isAbsent),
            score: sub!.isAbsent ? null : (sub!.score ?? null),
          });
        }
      }

      const provisionalAverage = this.computeProvisionalAverage(
        quizResolvedScores,
        publishedAssignmentItems,
      );

      rows.push({
        studentId: student.id,
        studentCode,
        fullName: student.fullName,
        email: student.email,
        videoPercent,
        scores,
        provisionalAverage,
      });
    }

    const canClose =
      !alreadyClosed &&
      ctx.enrolledStudents.length > 0 &&
      blockers.length === 0;

    return {
      classInfo: this.buildClassWithDetails(
        ctx.cls,
        ctx.course,
        ctx.lecturer,
        ctx.enrollments.length,
      ),
      canClose,
      alreadyClosed,
      blockers,
      columns,
      rows,
      disclaimer: PROVISIONAL_DISCLAIMER,
    };
  }

  /** Closes an eligible class permanently and records CLASS_CLOSED audit log (UC16, BR-24, BR-25, BR-30). */
  async closeClass(
    classId: string,
    actor: PublicUser,
    ip?: string,
  ): Promise<ClassClosurePreviewDto> {
    if (
      actor.role !== UserRole.ACADEMIC_STAFF &&
      actor.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ NV Giáo vụ hoặc Admin mới có quyền đóng lớp học.',
      });
    }

    const preview = await this.getClosurePreview(classId, actor);

    if (preview.alreadyClosed) {
      throw new BadRequestException({
        code: 'CLASS_ALREADY_CLOSED',
        message: 'Lớp học đã được đóng trước đó.',
      });
    }

    if (!preview.canClose) {
      throw new BadRequestException({
        code: 'CLASS_CLOSURE_BLOCKED',
        message: 'Lớp học chưa đủ điều kiện đóng lớp.',
        details: { blockers: preview.blockers },
      });
    }

    const closedAt = new Date().toISOString();
    await this.persistence.classes.updateById(classId, {
      status: ClassStatus.CLOSED,
      closedAt,
      updatedAt: closedAt,
    });

    await this.auditService.record({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: AuditAction.CLASS_CLOSED,
      targetType: 'class',
      targetId: classId,
      oldValue: { status: ClassStatus.OPEN },
      newValue: { status: ClassStatus.CLOSED, closedAt },
      ...(ip ? { ip } : {}),
    });

    return this.getClosurePreview(classId, actor);
  }

  /** Exports the class gradebook to an .xlsx Excel buffer using exceljs (UC16, BR-26). */
  async exportGradebookExcel(
    classId: string,
    user: PublicUser,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const preview = await this.getClosurePreview(classId, user);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CTECH LMS';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('BangDiem');

    const titleRow = sheet.addRow([
      `BẢNG ĐIỂM LỚP HỌC: ${preview.classInfo.code} - ${preview.classInfo.name}`,
    ]);
    titleRow.font = { bold: true, size: 14 };

    const metaRow = sheet.addRow([
      `Khóa học: ${preview.classInfo.courseCode} - ${preview.classInfo.courseTitle} | Học kỳ: ${preview.classInfo.termCode} | Giảng viên: ${preview.classInfo.lecturerName} | Trạng thái: ${preview.classInfo.status}`,
    ]);
    metaRow.font = { italic: true, size: 10 };

    sheet.addRow([]);

    const headers = [
      'STT',
      'MSSV',
      'Họ và tên',
      'Email',
      '% Video',
      ...preview.columns.map((col) => col.title),
      'ĐTB tạm tính',
    ];
    const headerRow = sheet.addRow(headers);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E3A8A' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    preview.rows.forEach((row, index) => {
      const values: (string | number)[] = [
        index + 1,
        row.studentCode,
        row.fullName,
        row.email,
        row.videoPercent,
        ...preview.columns.map((col) => {
          const val = row.scores[col.id];
          return val === null || val === undefined ? '' : val;
        }),
        row.provisionalAverage ?? '',
      ];
      const dataRow = sheet.addRow(values);
      dataRow.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
    });

    sheet.addRow([]);
    const footnoteRow = sheet.addRow([preview.disclaimer]);
    footnoteRow.font = { italic: true, size: 10 };

    // Size columns cleanly without stretching for the title/disclaimer rows
    headers.forEach((header, idx) => {
      const col = sheet.getColumn(idx + 1);
      const maxCellLen = preview.rows.reduce((max, row, rowIdx) => {
        const cellVal =
          idx === 0
            ? String(rowIdx + 1)
            : idx === 1
              ? row.studentCode
              : idx === 2
                ? row.fullName
                : idx === 3
                  ? row.email
                  : idx === 4
                    ? String(row.videoPercent)
                    : idx < 5 + preview.columns.length
                      ? String(
                          row.scores[preview.columns[idx - 5].id] ?? '',
                        )
                      : String(row.provisionalAverage ?? '');
        return Math.max(max, cellVal.length);
      }, header.length);
      col.width = Math.max(10, Math.min(36, maxCellLen + 4));
    });

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.isBuffer(rawBuffer)
      ? rawBuffer
      : Buffer.from(rawBuffer);

    const safeCode =
      preview.classInfo.code
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || classId;

    return {
      buffer,
      filename: `bang-diem-${safeCode}.xlsx`,
    };
  }

  private async loadClassAnalyticsContext(
    classId: string,
    user: PublicUser,
    forbiddenMessage: string,
  ): Promise<ClassAnalyticsContext> {
    const cls = await this.persistence.classes.findById(classId);
    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }

    this.assertClassAnalyticsAccess(cls, user, forbiddenMessage);

    const course = await this.persistence.courses.findById(cls.courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học của lớp.',
      });
    }

    const [
      lecturer,
      enrollments,
      allUsers,
      classProgress,
      quizzes,
      quizAttempts,
      assignments,
      submissions,
    ] = await Promise.all([
      this.persistence.users.findById(cls.lecturerId),
      this.persistence.enrollments.findMany({ classId: cls.id }),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ classId: cls.id }),
      this.persistence.quizzes.findMany({ classId: cls.id }),
      this.persistence.quizAttempts.findMany({ classId: cls.id }),
      this.persistence.assignments.findMany({ classId: cls.id }),
      this.persistence.submissions.findMany({ classId: cls.id }),
    ]);

    const userById = new Map(allUsers.map((u) => [u.id, u]));
    const enrolledStudents = enrollments
      .map((e) => userById.get(e.studentId))
      .filter((u): u is UserEntity => Boolean(u))
      .sort((a, b) =>
        (a.studentCode ?? a.username).localeCompare(
          b.studentCode ?? b.username,
        ),
      );

    const publishedQuizzes = quizzes
      .filter((q) => q.status === QuizStatus.PUBLISHED)
      .sort((a, b) => a.openAt.localeCompare(b.openAt));

    const sortedAssignments = [...assignments].sort((a, b) =>
      a.deadline.localeCompare(b.deadline),
    );

    return {
      cls,
      course,
      lecturer: lecturer ?? undefined,
      enrollments,
      enrolledStudents,
      classProgress,
      publishedQuizzes,
      quizAttempts,
      assignments: sortedAssignments,
      submissions,
    };
  }

  private assertClassAnalyticsAccess(
    cls: ClassEntity,
    user: PublicUser,
    message: string,
  ): void {
    if (
      user.role === UserRole.ADMIN ||
      user.role === UserRole.ACADEMIC_STAFF
    ) {
      return;
    }
    if (user.role === UserRole.LECTURER && cls.lecturerId === user.id) {
      return;
    }
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message,
    });
  }

  private buildClassWithDetails(
    cls: ClassEntity,
    course: CourseEntity,
    lecturer: UserEntity | undefined,
    enrolledCount: number,
  ): ClassWithDetailsDto {
    return {
      ...cls,
      courseTitle: course.title,
      courseCode: course.code,
      lecturerName: lecturer?.fullName ?? '',
      enrolledCount,
    };
  }

  private computeQuizBestScore(attempts: readonly QuizAttemptEntity[]): {
    bestScore: number | null;
    submittedCount: number;
  } {
    const submittedScores = attempts
      .filter(
        (a) =>
          a.status === AttemptStatus.DA_NOP && typeof a.score === 'number',
      )
      .map((a) => a.score as number);

    if (submittedScores.length === 0) {
      return { bestScore: null, submittedCount: 0 };
    }
    return {
      bestScore: Math.max(...submittedScores),
      submittedCount: submittedScores.length,
    };
  }

  private computeSubmissionStatus(
    submission: Pick<SubmissionEntity, 'isPublished' | 'submittedAt'> | null,
    deadlineIso: string,
    nowMs: number,
  ): SubmissionStatus {
    if (!submission) {
      return SubmissionStatus.CHUA_NOP;
    }
    if (submission.isPublished) {
      return SubmissionStatus.DA_CO_DIEM;
    }
    if (submission.submittedAt) {
      const deadlineMs = Date.parse(deadlineIso);
      return nowMs > deadlineMs
        ? SubmissionStatus.CHO_CHAM
        : SubmissionStatus.DA_NOP;
    }
    return SubmissionStatus.CHUA_NOP;
  }

  private isQuizOpen(
    quiz: QuizEntity,
    cls: ClassEntity,
    nowMs: number,
  ): boolean {
    if (cls.status !== ClassStatus.OPEN) {
      return false;
    }
    const openMs = Date.parse(quiz.openAt);
    const closeMs = Date.parse(quiz.closeAt);
    return (
      Number.isFinite(openMs) &&
      Number.isFinite(closeMs) &&
      nowMs >= openMs &&
      nowMs < closeMs
    );
  }

  private isAssignmentOpen(
    assignment: AssignmentEntity,
    cls: ClassEntity,
    nowMs: number,
  ): boolean {
    if (cls.status !== ClassStatus.OPEN) {
      return false;
    }
    const openMs = Date.parse(assignment.openAt);
    const deadlineMs = Date.parse(assignment.deadline);
    return (
      Number.isFinite(openMs) &&
      Number.isFinite(deadlineMs) &&
      nowMs >= openMs &&
      nowMs <= deadlineMs
    );
  }

  private computeProvisionalAverage(
    quizScores: readonly (number | null)[],
    assignmentScores: readonly {
      isPublished: boolean;
      isAbsent: boolean;
      score: number | null;
    }[],
  ): number | null {
    const numericScores: number[] = [];

    for (const qScore of quizScores) {
      if (typeof qScore === 'number' && Number.isFinite(qScore)) {
        numericScores.push(qScore);
      }
    }

    for (const item of assignmentScores) {
      if (
        item.isPublished &&
        !item.isAbsent &&
        typeof item.score === 'number' &&
        Number.isFinite(item.score)
      ) {
        numericScores.push(item.score);
      }
    }

    return this.computeMean(numericScores);
  }

  private buildScoreDistribution(
    scores: readonly number[],
  ): ScoreDistributionBucketDto[] {
    return SCORE_BUCKET_DEFS.map((bucket, idx) => {
      const isLast = idx === SCORE_BUCKET_DEFS.length - 1;
      const count = scores.filter((score) =>
        isLast
          ? score >= bucket.min && score <= bucket.max
          : score >= bucket.min && score < bucket.max,
      ).length;
      return { ...bucket, count };
    });
  }

  private collectCourseVideos(course: CourseEntity): VideoItem[] {
    return course.chapters.flatMap((ch) =>
      ch.lessons.flatMap((les) => les.videos),
    );
  }

  private buildCourseChapterSummaries(
    course: CourseEntity,
    progressList: readonly VideoProgressEntity[],
  ): ChapterProgressSummaryDto[] {
    return [...course.chapters]
      .sort((a, b) => a.order - b.order)
      .map((chapter) => this.buildChapterProgressSummary(chapter, progressList));
  }

  private buildChapterProgressSummary(
    chapter: ChapterEntity,
    progressList: readonly VideoProgressEntity[],
  ): ChapterProgressSummaryDto {
    const sortedLessons = [...chapter.lessons].sort(
      (a, b) => a.order - b.order,
    );
    const lessonVideos = sortedLessons.flatMap((lesson) =>
      lesson.videos.map((video) => ({ lesson, video })),
    );

    const videoIds = new Set(lessonVideos.map((entry) => entry.video.id));
    const chapterProgress = progressList.filter((p) =>
      videoIds.has(p.videoId),
    );
    const progressByVideoId = new Map(
      chapterProgress.map((p) => [p.videoId, p]),
    );

    const watchSummary = computeChapterWatchSummary(
      lessonVideos.map((entry) => entry.video),
      chapterProgress,
    );

    const videos: VideoProgressDetailDto[] = lessonVideos.map(
      ({ lesson, video }) => {
        const entry = progressByVideoId.get(video.id);
        const merged = entry
          ? mergeWatchedIntervals(entry.watchedIntervals, video.durationSec)
          : null;

        return {
          videoId: video.id,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          title: video.title,
          url: video.url,
          durationSec: video.durationSec,
          watchedSec: merged ? merged.watchedSec : 0,
          percent: merged ? merged.percent : 0,
          lastPositionSec: entry?.lastPositionSec ?? 0,
          watchedIntervals: merged ? merged.watchedIntervals : [],
        };
      },
    );

    return {
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      order: chapter.order,
      totalDurationSec: watchSummary.totalDurationSec,
      totalWatchedSec: watchSummary.totalWatchedSec,
      percent: watchSummary.percent,
      videoCount: lessonVideos.length,
      quizUnlocked: watchSummary.unlocked,
      bypassedNoVideo: lessonVideos.length === 0,
      videos,
    };
  }

  private computeMean(values: readonly number[]): number | null {
    if (values.length === 0) {
      return null;
    }
    const sum = values.reduce((acc, v) => acc + v, 0);
    return this.roundToTwo(sum / values.length);
  }

  private roundToTwo(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private groupBy<T>(
    items: readonly T[],
    getKey: (item: T) => string,
  ): Map<string, T[]> {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const key = getKey(item);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }
}
