import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  type ChapterEntity,
  type ChapterProgressSummaryDto,
  type ClassClosurePreviewDto,
  type ClassEntity,
  type ClassMonitorResponseDto,
  type ClassPostEntity,
  ClassPostType,
  ClassStatus,
  type ClassWithDetailsDto,
  type ClosureBlockerDto,
  type CompletionDistributionBucketDto,
  type CourseEntity,
  type EnrollmentEntity,
  type GradebookColumnDto,
  type GradebookQuizResultCell,
  type GradebookRowDto,
  type LecturerStudentProgressDetailDto,
  type PublicUser,
  type QuizAttemptEntity,
  type QuizEntity,
  QuizStatus,
  type StudentContinueLessonDto,
  type StudentCourseDashboardItemDto,
  type StudentDashboardResponseDto,
  type StudentPendingItemDto,
  type StudentQuizScoreItemDto,
  type StudentUpcomingForumTaskDto,
  type UserEntity,
  UserRole,
  VIDEO_GATE_THRESHOLD_PERCENT,
  type VideoProgressDetailDto,
  type VideoProgressEntity,
} from '@lms/shared';
import * as ExcelJS from 'exceljs';
import {
  collectCourseVideos,
  computeClassCompletion,
  computeQuizBestScoreFromAttempts,
  extractYearFromTermCode,
  isQuizPassed,
  normalizeClassTitle,
} from '../../common/utils/completion.util';
import {
  computeChapterWatchSummary,
  mergeWatchedIntervals,
} from '../../common/utils/video-intervals.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';

const COMPLETION_NOTE =
  'Điểm trắc nghiệm (> 50% là đạt) chỉ dùng để đánh giá hoàn thành bài kiểm tra, không tính điểm học phần.';

const COMPLETION_BUCKET_DEFS: readonly Omit<
  CompletionDistributionBucketDto,
  'count'
>[] = [
  { label: '0–25%', min: 0, max: 25 },
  { label: '25–50%', min: 25, max: 50 },
  { label: '50–75%', min: 50, max: 75 },
  { label: '75–99%', min: 75, max: 100 },
  { label: '100%', min: 100, max: 100 },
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
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly auditService: AuditService,
  ) {}

  /** Aggregates student learning completion, quiz pass status, forum tasks, and next lessons (UC14). */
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
      allClassPosts,
    ] = await Promise.all([
      this.persistence.enrollments.findMany({ studentId: student.id }),
      this.persistence.classes.findAll(),
      this.persistence.courses.findAll(),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ studentId: student.id }),
      this.persistence.quizzes.findAll(),
      this.persistence.quizAttempts.findMany({ studentId: student.id }),
      this.persistence.classPosts.findAll(),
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
    const attemptsByClass = this.groupBy(studentAttempts, (a) => a.classId);
    const postsByClass = this.groupBy(allClassPosts, (p) => p.classId);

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
      const allVideos = collectCourseVideos(course);
      const overallVideoPercent = computeChapterWatchSummary(
        allVideos,
        classProgress,
      ).percent;

      const classQuizzes = [...(quizzesByClass.get(cls.id) ?? [])].sort((a, b) =>
        a.openAt.localeCompare(b.openAt),
      );
      const classAttempts = attemptsByClass.get(cls.id) ?? [];
      const completion = computeClassCompletion(
        allVideos,
        classProgress,
        classQuizzes,
        classAttempts,
      );

      const pendingItems: StudentPendingItemDto[] = [];

      const quizzes: StudentQuizScoreItemDto[] = classQuizzes.map((quiz) => {
        const myAttempts = attemptsByQuiz.get(quiz.id) ?? [];
        const bestScore = computeQuizBestScoreFromAttempts(myAttempts);
        const scorePercent =
          bestScore !== null
            ? this.roundToTwo((bestScore / 10) * 100)
            : null;
        const passed = isQuizPassed(bestScore);
        const lockState = this.getQuizLockState(quiz, student.id);

        if (!passed && this.isQuizOpen(quiz, cls, nowMs)) {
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
          scorePercent,
          passed,
          isLockedForStudent: lockState.isLockedForStudent,
          lockReason: lockState.lockReason,
        };
      });

      const upcomingForumTasks = this.buildUpcomingForumTasks(
        postsByClass.get(cls.id) ?? [],
        cls.id,
        nowMs,
      );

      if (cls.status === ClassStatus.OPEN) {
        for (const task of upcomingForumTasks) {
          pendingItems.push({
            type: 'FORUM_TASK',
            id: task.id,
            title: task.title,
            dueAt: task.deadline,
          });
        }
      }

      const nextLesson = this.resolveNextLesson(
        cls,
        course,
        chapters,
        classQuizzes,
        attemptsByQuiz,
        completion.completionPercent,
        completion.isCompleted,
      );

      courseItems.push({
        classId: cls.id,
        classCode: cls.code,
        className: normalizeClassTitle(cls.name),
        courseTitle: course.title,
        lecturerName: lecturer?.fullName ?? '',
        year: extractYearFromTermCode(cls.termCode, cls.year),
        classStatus: cls.status,
        overallVideoPercent,
        videoCompletionPercent: completion.videoCompletionPercent,
        quizCompletionPercent: completion.quizCompletionPercent,
        completionPercent: completion.completionPercent,
        completedVideos: completion.completedVideos,
        totalVideos: completion.totalVideos,
        passedQuizzes: completion.passedQuizzes,
        totalQuizzes: completion.totalQuizzes,
        isCompleted: completion.isCompleted,
        nextLesson,
        upcomingForumTasks,
        chapters,
        quizzes,
        pendingItems,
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

    const averageCompletionPercent =
      courseItems.length > 0
        ? this.roundToTwo(
            courseItems.reduce((sum, c) => sum + c.completionPercent, 0) /
              courseItems.length,
          )
        : 0;

    const completedClassesCount = courseItems.filter(
      (c) => c.isCompleted,
    ).length;

    const totalPendingItems = courseItems.reduce(
      (sum, c) => sum + c.pendingItems.length,
      0,
    );

    const continueLessons: StudentContinueLessonDto[] = courseItems
      .filter((c) => c.nextLesson !== null)
      .sort((a, b) => {
        const aStarted = a.completionPercent > 0 ? 1 : 0;
        const bStarted = b.completionPercent > 0 ? 1 : 0;
        if (aStarted !== bStarted) {
          return bStarted - aStarted;
        }
        return (
          b.completionPercent - a.completionPercent ||
          a.classCode.localeCompare(b.classCode)
        );
      })
      .map((c) => c.nextLesson!);

    return {
      studentId: student.id,
      ...(student.studentCode ? { studentCode: student.studentCode } : {}),
      fullName: student.fullName,
      totalClasses: courseItems.length,
      completedClassesCount,
      averageVideoPercent,
      averageCompletionPercent,
      totalPendingItems,
      continueLessons,
      courses: courseItems,
    };
  }

  /** Builds per-student monitoring metrics and completion distribution for a class (UC15, BR-01). */
  async getClassMonitor(
    classId: string,
    user: PublicUser,
  ): Promise<ClassMonitorResponseDto> {
    const ctx = await this.loadClassAnalyticsContext(
      classId,
      user,
      'Bạn không có quyền xem thống kê lớp học này.',
    );

    const allVideos = collectCourseVideos(ctx.course);
    const progressByStudent = this.groupBy(
      ctx.classProgress,
      (p) => p.studentId,
    );
    const attemptsByStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => a.studentId,
    );
    const attemptsByQuizAndStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => `${a.quizId}::${a.studentId}`,
    );

    const students: LecturerStudentProgressDetailDto[] =
      ctx.enrolledStudents.map((student) => {
        const studentProgress = progressByStudent.get(student.id) ?? [];
        const studentAttempts = attemptsByStudent.get(student.id) ?? [];
        const overallVideoPercent = computeChapterWatchSummary(
          allVideos,
          studentProgress,
        ).percent;
        const completion = computeClassCompletion(
          allVideos,
          studentProgress,
          ctx.publishedQuizzes,
          studentAttempts,
        );

        const quizScores = ctx.publishedQuizzes.map((quiz) => {
          const attempts =
            attemptsByQuizAndStudent.get(`${quiz.id}::${student.id}`) ?? [];
          const bestScore = computeQuizBestScoreFromAttempts(attempts);
          const scorePercent =
            bestScore !== null
              ? this.roundToTwo((bestScore / 10) * 100)
              : null;
          const passed = isQuizPassed(bestScore);
          const lockState = this.getQuizLockState(quiz, student.id);

          return {
            quizId: quiz.id,
            title: quiz.title,
            bestScore,
            scorePercent,
            passed,
            isLockedForStudent: lockState.isLockedForStudent,
          };
        });

        const pendingCount =
          completion.totalVideos -
          completion.completedVideos +
          (completion.totalQuizzes - completion.passedQuizzes);

        return {
          studentId: student.id,
          studentCode: student.studentCode ?? student.username,
          fullName: student.fullName,
          email: student.email,
          overallVideoPercent,
          videoCompletionPercent: completion.videoCompletionPercent,
          quizCompletionPercent: completion.quizCompletionPercent,
          completionPercent: completion.completionPercent,
          completedVideos: completion.completedVideos,
          totalVideos: completion.totalVideos,
          passedQuizzes: completion.passedQuizzes,
          totalQuizzes: completion.totalQuizzes,
          isCompleted: completion.isCompleted,
          quizScores,
          pendingCount,
        };
      });

    const averageVideoPercent =
      students.length > 0
        ? this.roundToTwo(
            students.reduce((sum, s) => sum + s.overallVideoPercent, 0) /
              students.length,
          )
        : 0;

    const averageCompletionPercent =
      students.length > 0
        ? this.roundToTwo(
            students.reduce((sum, s) => sum + s.completionPercent, 0) /
              students.length,
          )
        : 0;

    const completedStudentCount = students.filter((s) => s.isCompleted).length;
    const incompleteStudentCount = students.length - completedStudentCount;

    const completionDistribution = this.buildCompletionDistribution(
      students.map((s) => s.completionPercent),
    );

    return {
      classInfo: this.buildClassWithDetails(
        ctx.cls,
        ctx.course,
        ctx.lecturer,
        ctx.enrollments.length,
      ),
      totalStudents: students.length,
      completedStudentCount,
      incompleteStudentCount,
      averageVideoPercent,
      averageCompletionPercent,
      completionDistribution,
      students,
    };
  }

  /** Evaluates class closure eligibility and constructs the completion report preview (UC16). */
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
    const allVideos = collectCourseVideos(ctx.course);

    const progressByStudent = this.groupBy(
      ctx.classProgress,
      (p) => p.studentId,
    );
    const attemptsByStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => a.studentId,
    );
    const attemptsByQuizAndStudent = this.groupBy(
      ctx.quizAttempts,
      (a) => `${a.quizId}::${a.studentId}`,
    );

    const columns: GradebookColumnDto[] = ctx.publishedQuizzes.map((q) => ({
      id: q.id,
      type: 'QUIZ' as const,
      title: q.title,
    }));

    const blockers: ClosureBlockerDto[] = [];
    const rows: GradebookRowDto[] = [];

    for (const student of ctx.enrolledStudents) {
      const studentCode = student.studentCode ?? student.username;
      const studentProgress = progressByStudent.get(student.id) ?? [];
      const studentAttempts = attemptsByStudent.get(student.id) ?? [];
      const videoPercent = computeChapterWatchSummary(
        allVideos,
        studentProgress,
      ).percent;
      const completion = computeClassCompletion(
        allVideos,
        studentProgress,
        ctx.publishedQuizzes,
        studentAttempts,
      );

      const quizResults: Record<string, GradebookQuizResultCell> = {};

      for (const quiz of ctx.publishedQuizzes) {
        const attempts =
          attemptsByQuizAndStudent.get(`${quiz.id}::${student.id}`) ?? [];
        const bestScore = computeQuizBestScoreFromAttempts(attempts);
        const passed = isQuizPassed(bestScore);
        const status: GradebookQuizResultCell['status'] = passed
          ? 'Đạt'
          : bestScore !== null
            ? 'Chưa đạt'
            : 'Chưa làm';

        quizResults[quiz.id] = {
          score: bestScore,
          passed,
          status,
        };

        const closeMs = Date.parse(quiz.closeAt);
        const isClosedQuiz = Number.isFinite(closeMs) && nowMs >= closeMs;

        if (!isClosedQuiz && !passed) {
          blockers.push({
            studentId: student.id,
            studentCode,
            fullName: student.fullName,
            itemType: 'QUIZ',
            itemId: quiz.id,
            itemTitle: quiz.title,
            reason: 'Sinh viên chưa đạt hoặc chưa hoàn thành bài kiểm tra đang mở',
          });
        }
      }

      rows.push({
        studentId: student.id,
        studentCode,
        fullName: student.fullName,
        email: student.email,
        videoPercent,
        completionPercent: completion.completionPercent,
        passedQuizzes: completion.passedQuizzes,
        totalQuizzes: completion.totalQuizzes,
        isCompleted: completion.isCompleted,
        quizResults,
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
      note: COMPLETION_NOTE,
    };
  }

  /** Closes an eligible class permanently and records CLASS_CLOSED audit log (UC16, BR-25, BR-30). */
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

  /** Exports the class completion report to an .xlsx Excel buffer using exceljs (UC16). */
  async exportGradebookExcel(
    classId: string,
    user: PublicUser,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const preview = await this.getClosurePreview(classId, user);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CTECH LMS';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('BaoCaoHoanThanh');

    const titleRow = sheet.addRow([
      'BÁO CÁO TIẾN ĐỘ HOÀN THÀNH LỚP HỌC PHẦN',
    ]);
    titleRow.font = { bold: true, size: 14 };

    const metaRow = sheet.addRow([
      `Lớp: ${preview.classInfo.code} - ${preview.classInfo.name} | Khóa học: ${preview.classInfo.courseCode} - ${preview.classInfo.courseTitle} | Học kỳ: ${preview.classInfo.termCode} (${preview.classInfo.year}) | Giảng viên: ${preview.classInfo.lecturerName} | Trạng thái: ${preview.classInfo.status}`,
    ]);
    metaRow.font = { italic: true, size: 10 };

    sheet.addRow([]);

    const headers = [
      'STT',
      'MSSV',
      'Họ và tên',
      'Email',
      'Video (%)',
      'Trắc nghiệm đạt',
      'Tỷ lệ hoàn thành (%)',
      ...preview.columns.map((col) => col.title),
      'Kết quả lớp',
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

    const formatQuizCell = (
      cell: GradebookQuizResultCell | undefined,
    ): string => {
      if (!cell) {
        return 'Chưa làm';
      }
      return cell.score !== null
        ? `${cell.score} (${cell.status})`
        : cell.status;
    };

    preview.rows.forEach((row, index) => {
      const values: (string | number)[] = [
        index + 1,
        row.studentCode,
        row.fullName,
        row.email,
        row.videoPercent,
        `${row.passedQuizzes}/${row.totalQuizzes}`,
        row.completionPercent,
        ...preview.columns.map((col) =>
          formatQuizCell(row.quizResults[col.id]),
        ),
        row.isCompleted ? 'Đã hoàn thành' : 'Chưa hoàn thành',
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
    const footnoteRow = sheet.addRow([preview.note]);
    footnoteRow.font = { italic: true, size: 10 };

    const fixedCount = 7;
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
                    : idx === 5
                      ? `${row.passedQuizzes}/${row.totalQuizzes}`
                      : idx === 6
                        ? String(row.completionPercent)
                        : idx < fixedCount + preview.columns.length
                          ? formatQuizCell(
                              row.quizResults[
                                preview.columns[idx - fixedCount].id
                              ],
                            )
                          : row.isCompleted
                            ? 'Đã hoàn thành'
                            : 'Chưa hoàn thành';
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
      filename: `bao-cao-hoan-thanh-${safeCode}.xlsx`,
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
    ] = await Promise.all([
      this.persistence.users.findById(cls.lecturerId),
      this.persistence.enrollments.findMany({ classId: cls.id }),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ classId: cls.id }),
      this.persistence.quizzes.findMany({ classId: cls.id }),
      this.persistence.quizAttempts.findMany({ classId: cls.id }),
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

    return {
      cls,
      course,
      lecturer: lecturer ?? undefined,
      enrollments,
      enrolledStudents,
      classProgress,
      publishedQuizzes,
      quizAttempts,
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
      name: normalizeClassTitle(cls.name),
      year: extractYearFromTermCode(cls.termCode, cls.year),
      courseTitle: course.title,
      courseCode: course.code,
      lecturerName: lecturer?.fullName ?? '',
      enrolledCount,
    };
  }

  private getQuizLockState(
    quiz: QuizEntity,
    studentId: string,
  ): { isLockedForStudent: boolean; lockReason: string | null } {
    if (quiz.isLockedForClass) {
      return {
        isLockedForStudent: true,
        lockReason: 'Bài kiểm tra đã bị giảng viên khóa cho cả lớp.',
      };
    }
    if ((quiz.lockedStudentIds ?? []).includes(studentId)) {
      return {
        isLockedForStudent: true,
        lockReason: 'Bài kiểm tra đã bị giảng viên khóa đối với bạn.',
      };
    }
    return { isLockedForStudent: false, lockReason: null };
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

  private buildUpcomingForumTasks(
    posts: readonly ClassPostEntity[],
    classId: string,
    nowMs: number,
  ): StudentUpcomingForumTaskDto[] {
    return posts
      .filter((post) => {
        if (post.type !== ClassPostType.TASK && !post.deadline) {
          return false;
        }
        if (!post.deadline) {
          return false;
        }
        const deadlineMs = Date.parse(post.deadline);
        return Number.isFinite(deadlineMs) && deadlineMs > nowMs;
      })
      .sort((a, b) => Date.parse(a.deadline!) - Date.parse(b.deadline!))
      .map((post) => ({
        id: post.id,
        classId,
        title: post.title,
        type: post.type,
        deadline: post.deadline!,
        attachmentCount: (post.attachments ?? []).length,
      }));
  }

  private resolveNextLesson(
    cls: ClassEntity,
    course: CourseEntity,
    chapters: readonly ChapterProgressSummaryDto[],
    publishedQuizzes: readonly QuizEntity[],
    attemptsByQuiz: ReadonlyMap<string, QuizAttemptEntity[]>,
    completionPercent: number,
    isCompleted: boolean,
  ): StudentContinueLessonDto | null {
    if (cls.status !== ClassStatus.OPEN || isCompleted) {
      return null;
    }

    const chapterSummaryById = new Map(
      chapters.map((ch) => [ch.chapterId, ch]),
    );
    const sortedChapters = [...course.chapters].sort(
      (a, b) => a.order - b.order,
    );

    // 1. First chapter/lesson that has a video with < 80% watched
    for (const chapter of sortedChapters) {
      const chSummary = chapterSummaryById.get(chapter.id);
      const videoDetailById = new Map(
        (chSummary?.videos ?? []).map((v) => [v.videoId, v]),
      );
      const sortedLessons = [...chapter.lessons].sort(
        (a, b) => a.order - b.order,
      );

      for (const lesson of sortedLessons) {
        for (const video of lesson.videos) {
          if (!Number.isFinite(Number(video.durationSec)) || Number(video.durationSec) <= 0) {
            continue;
          }
          const detail = videoDetailById.get(video.id);
          const videoPercent = detail?.percent ?? 0;
          if (videoPercent < VIDEO_GATE_THRESHOLD_PERCENT) {
            return {
              classId: cls.id,
              classCode: cls.code,
              className: normalizeClassTitle(cls.name),
              courseTitle: course.title,
              chapterId: chapter.id,
              chapterTitle: chapter.title,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              videoId: video.id,
              videoPercent,
              completionPercent,
            };
          }
        }
      }
    }

    // 2. Else first lesson of a chapter whose published quiz is not yet passed
    for (const chapter of sortedChapters) {
      const chapterQuizzes = publishedQuizzes.filter(
        (q) => q.chapterId === chapter.id,
      );
      const hasUnpassedQuiz = chapterQuizzes.some((q) => {
        const bestScore = computeQuizBestScoreFromAttempts(
          attemptsByQuiz.get(q.id) ?? [],
        );
        return !isQuizPassed(bestScore);
      });

      if (!hasUnpassedQuiz) {
        continue;
      }

      const sortedLessons = [...chapter.lessons].sort(
        (a, b) => a.order - b.order,
      );
      const targetLesson = sortedLessons[0];
      if (targetLesson) {
        const chSummary = chapterSummaryById.get(chapter.id);
        const firstVideo = targetLesson.videos[0] ?? null;
        const firstVideoPercent = firstVideo
          ? (chSummary?.videos.find((v) => v.videoId === firstVideo.id)
              ?.percent ??
            chSummary?.percent ??
            100)
          : (chSummary?.percent ?? 100);

        return {
          classId: cls.id,
          classCode: cls.code,
          className: normalizeClassTitle(cls.name),
          courseTitle: course.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          lessonId: targetLesson.id,
          lessonTitle: targetLesson.title,
          videoId: firstVideo ? firstVideo.id : null,
          videoPercent: firstVideoPercent,
          completionPercent,
        };
      }
    }

    // 3. Fallback if an unpassed quiz targets a chapter without lessons
    for (const chapter of sortedChapters) {
      const sortedLessons = [...chapter.lessons].sort(
        (a, b) => a.order - b.order,
      );
      const targetLesson = sortedLessons[0];
      if (targetLesson) {
        const chSummary = chapterSummaryById.get(chapter.id);
        const firstVideo = targetLesson.videos[0] ?? null;
        return {
          classId: cls.id,
          classCode: cls.code,
          className: normalizeClassTitle(cls.name),
          courseTitle: course.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          lessonId: targetLesson.id,
          lessonTitle: targetLesson.title,
          videoId: firstVideo ? firstVideo.id : null,
          videoPercent: chSummary?.percent ?? 0,
          completionPercent,
        };
      }
    }

    return null;
  }

  private buildCompletionDistribution(
    percents: readonly number[],
  ): CompletionDistributionBucketDto[] {
    return COMPLETION_BUCKET_DEFS.map((bucket, idx) => {
      const isLast = idx === COMPLETION_BUCKET_DEFS.length - 1;
      const count = percents.filter((pct) =>
        isLast
          ? pct >= bucket.min && pct <= bucket.max
          : pct >= bucket.min && pct < bucket.max,
      ).length;
      return { ...bucket, count };
    });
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
