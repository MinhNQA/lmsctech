import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AssignmentEntity,
  type AssignmentGradingBoardDto,
  type AssignmentListItemDto,
  AuditAction,
  type ClassEntity,
  ClassStatus,
  type ClassSubmissionRowDto,
  type CreateAssignmentRequestDto,
  GRADE_EDIT_REASON_THRESHOLD,
  type GradeHistoryEntry,
  type GradeSubmissionRequestDto,
  type PublicUser,
  type PublishGradesRequestDto,
  type SubmissionEntity,
  SubmissionStatus,
  type UpdateAssignmentRequestDto,
  UserRole,
} from '@lms/shared';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { validateSubmissionFile } from '../../common/utils/file-validation.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';

export interface UploadedSubmissionFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface PublishGradesResultDto {
  publishedCount: number;
  submissions: SubmissionEntity[];
}

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly auditService: AuditService,
  ) {}

  private getSubmissionsDir(): string {
    const uploadRoot =
      process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()
        ? resolve(process.env.UPLOAD_DIR.trim())
        : resolve(process.cwd(), 'uploads');
    return resolve(uploadRoot, 'submissions');
  }

  private buildSafeSubmissionFilename(
    originalName: string,
    extension: string,
  ): string {
    const rawBase = basename(originalName, extname(originalName));
    const safeBase =
      rawBase
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'submission';
    return `${Date.now()}-${randomUUID().slice(0, 8)}-${safeBase}${extension}`;
  }

  private async findAssignmentOrThrow(
    assignmentId: string,
  ): Promise<AssignmentEntity> {
    const assignment = await this.persistence.assignments.findById(assignmentId);
    if (!assignment) {
      throw new NotFoundException({
        code: 'ASSIGNMENT_NOT_FOUND',
        message: 'Không tìm thấy bài tập.',
      });
    }
    return assignment;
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

  private async assertAssignmentReadable(
    cls: ClassEntity,
    user: PublicUser,
  ): Promise<void> {
    if (
      user.role === UserRole.ADMIN ||
      user.role === UserRole.ACADEMIC_STAFF
    ) {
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
      message: 'Bạn không có quyền truy cập bài tập này.',
    });
  }

  private assertGradingBoardReadable(cls: ClassEntity, user: PublicUser): void {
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
      message: 'Bạn không có quyền xem bảng chấm điểm của lớp học này.',
    });
  }

  computeDisplayStatus(
    submission: Pick<SubmissionEntity, 'isPublished' | 'submittedAt'> | null,
    deadlineIso: string,
    nowMs: number = Date.now(),
  ): SubmissionStatus {
    if (!submission) {
      return SubmissionStatus.CHUA_NOP;
    }
    if (submission.isPublished) {
      return SubmissionStatus.DA_CO_DIEM;
    }
    if (submission.submittedAt) {
      const deadlineMs = new Date(deadlineIso).getTime();
      return nowMs > deadlineMs
        ? SubmissionStatus.CHO_CHAM
        : SubmissionStatus.DA_NOP;
    }
    return SubmissionStatus.CHUA_NOP;
  }

  private sanitizeSubmissionForUser(
    submission: SubmissionEntity,
    deadlineIso: string,
    user: PublicUser,
    nowMs: number = Date.now(),
  ): SubmissionEntity {
    const status = this.computeDisplayStatus(submission, deadlineIso, nowMs);
    if (user.role === UserRole.STUDENT && !submission.isPublished) {
      return {
        ...submission,
        status,
        score: null,
        isAbsent: false,
        comment: undefined,
        gradeHistory: [],
      };
    }
    return {
      ...submission,
      status,
    };
  }

  private validateScheduleDates(
    openAtIso: string,
    deadlineIso: string,
    requireFutureDeadline: boolean,
    nowMs: number = Date.now(),
  ): { openAt: string; deadline: string } {
    const openAtMs = new Date(openAtIso).getTime();
    const deadlineMs = new Date(deadlineIso).getTime();

    if (Number.isNaN(openAtMs) || Number.isNaN(deadlineMs)) {
      throw new BadRequestException({
        code: 'INVALID_DEADLINE',
        message: 'Thời gian mở bài hoặc hạn nộp bài không hợp lệ.',
      });
    }

    if (openAtMs >= deadlineMs) {
      throw new BadRequestException({
        code: 'INVALID_DEADLINE',
        message: 'Thời gian mở bài phải trước hạn nộp bài.',
      });
    }

    if (requireFutureDeadline && deadlineMs <= nowMs) {
      throw new BadRequestException({
        code: 'INVALID_DEADLINE',
        message: 'Hạn nộp bài phải ở tương lai.',
      });
    }

    return {
      openAt: new Date(openAtMs).toISOString(),
      deadline: new Date(deadlineMs).toISOString(),
    };
  }

  private isGradedSubmission(sub: SubmissionEntity): boolean {
    return (
      (sub.score !== null && sub.score !== undefined) || sub.isAbsent === true
    );
  }

  private buildListItemDto(
    assignment: AssignmentEntity,
    cls: ClassEntity,
    user: PublicUser,
    classEnrolledCount: number,
    assignmentSubmissions: readonly SubmissionEntity[],
    nowMs: number,
  ): AssignmentListItemDto {
    const deadlineMs = new Date(assignment.deadline).getTime();
    const isPastDeadline = nowMs > deadlineMs;

    if (user.role === UserRole.STUDENT) {
      const ownSub =
        assignmentSubmissions.find((s) => s.studentId === user.id) ?? null;
      return {
        ...assignment,
        className: cls.name,
        classCode: cls.code,
        classStatus: cls.status,
        isPastDeadline,
        mySubmission: ownSub
          ? this.sanitizeSubmissionForUser(
              ownSub,
              assignment.deadline,
              user,
              nowMs,
            )
          : null,
      };
    }

    const submittedCount = assignmentSubmissions.filter(
      (s) => s.submittedAt != null,
    ).length;
    const gradedCount = assignmentSubmissions.filter((s) =>
      this.isGradedSubmission(s),
    ).length;
    const publishedCount = assignmentSubmissions.filter(
      (s) => s.isPublished,
    ).length;

    return {
      ...assignment,
      className: cls.name,
      classCode: cls.code,
      classStatus: cls.status,
      isPastDeadline,
      enrolledCount: classEnrolledCount,
      submittedCount,
      gradedCount,
      publishedCount,
    };
  }

  async list(
    user: PublicUser,
    classId?: string,
  ): Promise<AssignmentListItemDto[]> {
    const [allAssignments, allClasses, allEnrollments, allSubmissions] =
      await Promise.all([
        this.persistence.assignments.findAll(),
        this.persistence.classes.findAll(),
        this.persistence.enrollments.findAll(),
        this.persistence.submissions.findAll(),
      ]);

    const classById = new Map(allClasses.map((c) => [c.id, c]));
    const enrolledCountByClass = new Map<string, number>();
    const studentEnrolledClassIds = new Set<string>();

    for (const enrollment of allEnrollments) {
      enrolledCountByClass.set(
        enrollment.classId,
        (enrolledCountByClass.get(enrollment.classId) ?? 0) + 1,
      );
      if (user.role === UserRole.STUDENT && enrollment.studentId === user.id) {
        studentEnrolledClassIds.add(enrollment.classId);
      }
    }

    const submissionsByAssignment = new Map<string, SubmissionEntity[]>();
    for (const sub of allSubmissions) {
      const list = submissionsByAssignment.get(sub.assignmentId) ?? [];
      list.push(sub);
      submissionsByAssignment.set(sub.assignmentId, list);
    }

    const filterClassId = classId?.trim();
    const nowMs = Date.now();

    return allAssignments
      .filter((assignment) => {
        if (filterClassId && assignment.classId !== filterClassId) {
          return false;
        }
        const cls = classById.get(assignment.classId);
        if (!cls) {
          return false;
        }
        if (
          user.role === UserRole.ADMIN ||
          user.role === UserRole.ACADEMIC_STAFF
        ) {
          return true;
        }
        if (user.role === UserRole.LECTURER) {
          return cls.lecturerId === user.id;
        }
        if (user.role === UserRole.STUDENT) {
          return studentEnrolledClassIds.has(cls.id);
        }
        return false;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((assignment) => {
        const cls = classById.get(assignment.classId)!;
        return this.buildListItemDto(
          assignment,
          cls,
          user,
          enrolledCountByClass.get(cls.id) ?? 0,
          submissionsByAssignment.get(assignment.id) ?? [],
          nowMs,
        );
      });
  }

  async getById(id: string, user: PublicUser): Promise<AssignmentListItemDto> {
    const assignment = await this.findAssignmentOrThrow(id);
    const cls = await this.findClassOrThrow(assignment.classId);
    await this.assertAssignmentReadable(cls, user);

    const [enrolledCount, assignmentSubmissions] = await Promise.all([
      this.persistence.enrollments.count((e) => e.classId === cls.id),
      this.persistence.submissions.findMany(
        (s) => s.assignmentId === assignment.id,
      ),
    ]);

    return this.buildListItemDto(
      assignment,
      cls,
      user,
      enrolledCount,
      assignmentSubmissions,
      Date.now(),
    );
  }

  async create(
    dto: CreateAssignmentRequestDto,
    user: PublicUser,
  ): Promise<AssignmentListItemDto> {
    const cls = await this.findClassOrThrow(dto.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    const nowMs = Date.now();
    const { openAt, deadline } = this.validateScheduleDates(
      dto.openAt,
      dto.deadline,
      true,
      nowMs,
    );

    const nowIso = new Date(nowMs).toISOString();
    const trimmedChapterId = dto.chapterId?.trim();
    const entity: AssignmentEntity = {
      id: `asg-${randomUUID()}`,
      classId: cls.id,
      ...(trimmedChapterId ? { chapterId: trimmedChapterId } : {}),
      title: dto.title.trim(),
      description: (dto.description ?? '').trim(),
      attachments: [],
      openAt,
      deadline,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const created = await this.persistence.assignments.create(entity);
    const enrolledCount = await this.persistence.enrollments.count(
      (e) => e.classId === cls.id,
    );
    return this.buildListItemDto(created, cls, user, enrolledCount, [], nowMs);
  }

  async update(
    id: string,
    dto: UpdateAssignmentRequestDto,
    user: PublicUser,
  ): Promise<AssignmentListItemDto> {
    const assignment = await this.findAssignmentOrThrow(id);
    const cls = await this.findClassOrThrow(assignment.classId);
    this.assertLecturerOrAdminOwner(cls, user);
    this.assertClassOpen(cls);

    const nextOpenAt = dto.openAt ?? assignment.openAt;
    const nextDeadline = dto.deadline ?? assignment.deadline;
    const nowMs = Date.now();
    const { openAt, deadline } = this.validateScheduleDates(
      nextOpenAt,
      nextDeadline,
      false,
      nowMs,
    );

    const patch: Partial<AssignmentEntity> = {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() }
        : {}),
      ...(dto.chapterId !== undefined
        ? { chapterId: dto.chapterId.trim() || undefined }
        : {}),
      openAt,
      deadline,
      updatedAt: new Date(nowMs).toISOString(),
    };

    const updated =
      (await this.persistence.assignments.updateById(assignment.id, patch)) ?? {
        ...assignment,
        ...patch,
      };

    const [enrolledCount, assignmentSubmissions] = await Promise.all([
      this.persistence.enrollments.count((e) => e.classId === cls.id),
      this.persistence.submissions.findMany(
        (s) => s.assignmentId === assignment.id,
      ),
    ]);

    return this.buildListItemDto(
      updated,
      cls,
      user,
      enrolledCount,
      assignmentSubmissions,
      nowMs,
    );
  }

  async submit(
    assignmentId: string,
    file: UploadedSubmissionFile | undefined,
    student: PublicUser,
    idempotencyKey?: string,
  ): Promise<SubmissionEntity> {
    if (student.role !== UserRole.STUDENT) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ sinh viên mới có thể nộp bài tập.',
      });
    }

    const assignment = await this.findAssignmentOrThrow(assignmentId);
    const cls = await this.findClassOrThrow(assignment.classId);

    const enrollment = await this.persistence.enrollments.findOne(
      (e) => e.classId === cls.id && e.studentId === student.id,
    );
    if (!enrollment) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn chưa được ghi danh vào lớp học này.',
      });
    }

    this.assertClassOpen(cls);

    const normalizedKey = idempotencyKey?.trim() || undefined;
    const existing = await this.persistence.submissions.findOne(
      (s) => s.assignmentId === assignment.id && s.studentId === student.id,
    );

    const nowMs = Date.now();
    if (
      normalizedKey &&
      existing &&
      existing.lastIdempotencyKey === normalizedKey
    ) {
      return this.sanitizeSubmissionForUser(
        existing,
        assignment.deadline,
        student,
        nowMs,
      );
    }

    if (nowMs > new Date(assignment.deadline).getTime()) {
      throw new BadRequestException({
        code: 'DEADLINE_PASSED',
        message: 'Đã quá hạn nộp bài tập.',
      });
    }

    if (existing && existing.submittedAt != null) {
      throw new ConflictException({
        code: 'ALREADY_SUBMITTED',
        message: 'Bạn đã nộp bài tập này rồi. Chỉ được phép nộp 1 lần.',
      });
    }

    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Vui lòng chọn tệp bài làm để nộp.',
      });
    }

    const validated = validateSubmissionFile({
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      buffer: file.buffer,
    });

    const submissionsDir = this.getSubmissionsDir();
    await mkdir(submissionsDir, { recursive: true });
    const safeName = this.buildSafeSubmissionFilename(
      file.originalname,
      validated.extension,
    );
    const diskPath = resolve(submissionsDir, safeName);
    await writeFile(diskPath, file.buffer);

    const fileUrl = `/uploads/submissions/${safeName}`;
    const nowIso = new Date(nowMs).toISOString();

    let saved: SubmissionEntity;
    if (existing) {
      const patch: Partial<SubmissionEntity> = {
        fileUrl,
        fileName: file.originalname,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        submittedAt: nowIso,
        status: SubmissionStatus.DA_NOP,
        ...(normalizedKey ? { lastIdempotencyKey: normalizedKey } : {}),
        updatedAt: nowIso,
      };
      saved =
        (await this.persistence.submissions.updateById(existing.id, patch)) ?? {
          ...existing,
          ...patch,
        };
    } else {
      const createdEntity: SubmissionEntity = {
        id: `sub-${randomUUID()}`,
        assignmentId: assignment.id,
        classId: cls.id,
        studentId: student.id,
        fileUrl,
        fileName: file.originalname,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        submittedAt: nowIso,
        status: SubmissionStatus.DA_NOP,
        score: null,
        isAbsent: false,
        isPublished: false,
        publishedEditCount: 0,
        gradeHistory: [],
        ...(normalizedKey ? { lastIdempotencyKey: normalizedKey } : {}),
        updatedAt: nowIso,
      };
      saved = await this.persistence.submissions.create(createdEntity);
    }

    return this.sanitizeSubmissionForUser(
      saved,
      assignment.deadline,
      student,
      nowMs,
    );
  }

  async getGradingBoard(
    assignmentId: string,
    user: PublicUser,
  ): Promise<AssignmentGradingBoardDto> {
    const assignment = await this.findAssignmentOrThrow(assignmentId);
    const cls = await this.findClassOrThrow(assignment.classId);
    this.assertGradingBoardReadable(cls, user);

    const [enrollments, allUsers, submissions] = await Promise.all([
      this.persistence.enrollments.findMany((e) => e.classId === cls.id),
      this.persistence.users.findAll(),
      this.persistence.submissions.findMany(
        (s) => s.assignmentId === assignment.id,
      ),
    ]);

    const userById = new Map(allUsers.map((u) => [u.id, u]));
    const submissionByStudentId = new Map(
      submissions.map((s) => [s.studentId, s]),
    );
    const nowMs = Date.now();

    const rows: ClassSubmissionRowDto[] = enrollments
      .map((enrollment) => {
        const studentUser = userById.get(enrollment.studentId);
        const rawSub = submissionByStudentId.get(enrollment.studentId) ?? null;
        const submission = rawSub
          ? this.sanitizeSubmissionForUser(
              rawSub,
              assignment.deadline,
              user,
              nowMs,
            )
          : null;

        return {
          studentId: enrollment.studentId,
          studentCode: studentUser?.studentCode ?? '',
          fullName: studentUser?.fullName ?? '',
          email: studentUser?.email ?? '',
          submission,
        };
      })
      .sort((a, b) =>
        (a.studentCode || a.fullName).localeCompare(b.studentCode || b.fullName),
      );

    return {
      assignment,
      classStatus: cls.status,
      className: cls.name,
      classCode: cls.code,
      rows,
    };
  }

  async gradeBySubmissionId(
    submissionId: string,
    dto: GradeSubmissionRequestDto,
    lecturer: PublicUser,
    ip?: string,
  ): Promise<SubmissionEntity> {
    const existing = await this.persistence.submissions.findById(submissionId);
    if (!existing) {
      throw new NotFoundException({
        code: 'SUBMISSION_NOT_FOUND',
        message: 'Không tìm thấy bài nộp.',
      });
    }

    const assignment = await this.findAssignmentOrThrow(existing.assignmentId);
    const cls = await this.findClassOrThrow(assignment.classId);
    this.assertLecturerOrAdminOwner(cls, lecturer);
    this.assertClassOpen(cls);

    return this.applyGrade(
      assignment,
      cls,
      existing.studentId,
      existing,
      dto,
      lecturer,
      ip,
    );
  }

  async gradeForStudent(
    assignmentId: string,
    studentId: string,
    dto: GradeSubmissionRequestDto,
    lecturer: PublicUser,
    ip?: string,
  ): Promise<SubmissionEntity> {
    const assignment = await this.findAssignmentOrThrow(assignmentId);
    const cls = await this.findClassOrThrow(assignment.classId);
    this.assertLecturerOrAdminOwner(cls, lecturer);
    this.assertClassOpen(cls);

    const enrollment = await this.persistence.enrollments.findOne(
      (e) => e.classId === cls.id && e.studentId === studentId,
    );
    if (!enrollment) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_ENROLLED',
        message: 'Sinh viên không thuộc lớp học này.',
      });
    }

    const existing = await this.persistence.submissions.findOne(
      (s) => s.assignmentId === assignment.id && s.studentId === studentId,
    );

    return this.applyGrade(
      assignment,
      cls,
      studentId,
      existing ?? null,
      dto,
      lecturer,
      ip,
    );
  }

  private async applyGrade(
    assignment: AssignmentEntity,
    cls: ClassEntity,
    studentId: string,
    existing: SubmissionEntity | null,
    dto: GradeSubmissionRequestDto,
    lecturer: PublicUser,
    ip?: string,
  ): Promise<SubmissionEntity> {
    const nextIsAbsent = Boolean(dto.isAbsent);
    let nextScore: number | null;

    if (nextIsAbsent) {
      nextScore = null;
    } else {
      if (
        typeof dto.score !== 'number' ||
        Number.isNaN(dto.score) ||
        !Number.isFinite(dto.score) ||
        dto.score < 0 ||
        dto.score > 10
      ) {
        throw new BadRequestException({
          code: 'INVALID_SCORE',
          message: 'Điểm số phải nằm trong khoảng từ 0 đến 10.',
        });
      }
      nextScore = dto.score;
    }

    const nextComment =
      dto.comment !== undefined
        ? dto.comment.trim() || undefined
        : existing?.comment;
    const trimmedReason = dto.reason?.trim() || undefined;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const nextIsPublished =
      existing?.isPublished === true || dto.publish === true;

    let nextPublishedEditCount = existing?.publishedEditCount ?? 0;
    let nextGradeHistory: GradeHistoryEntry[] = [
      ...(existing?.gradeHistory ?? []),
    ];

    if (existing && existing.isPublished) {
      nextPublishedEditCount += 1;
      if (
        nextPublishedEditCount >= GRADE_EDIT_REASON_THRESHOLD &&
        !trimmedReason
      ) {
        throw new BadRequestException({
          code: 'GRADE_EDIT_REASON_REQUIRED',
          message:
            'Từ lần sửa điểm thứ 3 sau công bố trở đi, bắt buộc nhập lý do.',
        });
      }

      const historyEntry: GradeHistoryEntry = {
        oldScore: existing.score ?? null,
        newScore: nextScore,
        oldAbsent: existing.isAbsent,
        newAbsent: nextIsAbsent,
        ...(existing.comment !== undefined
          ? { oldComment: existing.comment }
          : {}),
        ...(nextComment !== undefined ? { newComment: nextComment } : {}),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
        editedBy: lecturer.id,
        editedAt: nowIso,
      };
      nextGradeHistory = [...nextGradeHistory, historyEntry];
    }

    const nextStatus = this.computeDisplayStatus(
      {
        isPublished: nextIsPublished,
        submittedAt: existing?.submittedAt ?? null,
      },
      assignment.deadline,
      nowMs,
    );

    let saved: SubmissionEntity;
    if (existing) {
      const patch: Partial<SubmissionEntity> = {
        score: nextScore,
        isAbsent: nextIsAbsent,
        comment: nextComment,
        isPublished: nextIsPublished,
        status: nextStatus,
        publishedEditCount: nextPublishedEditCount,
        gradeHistory: nextGradeHistory,
        updatedAt: nowIso,
      };
      saved =
        (await this.persistence.submissions.updateById(existing.id, patch)) ?? {
          ...existing,
          ...patch,
        };

      if (existing.isPublished) {
        await this.auditService.record({
          actorId: lecturer.id,
          actorUsername: lecturer.username,
          actorRole: lecturer.role,
          action: AuditAction.GRADE_EDITED,
          targetType: 'submission',
          targetId: existing.id,
          oldValue: {
            score: existing.score ?? null,
            isAbsent: existing.isAbsent,
            comment: existing.comment ?? null,
          },
          newValue: {
            score: nextScore,
            isAbsent: nextIsAbsent,
            comment: nextComment ?? null,
          },
          reason: trimmedReason ?? null,
          ip,
        });
      }
    } else {
      const createdEntity: SubmissionEntity = {
        id: `sub-${randomUUID()}`,
        assignmentId: assignment.id,
        classId: cls.id,
        studentId,
        fileUrl: null,
        fileName: null,
        mimeType: null,
        sizeBytes: null,
        submittedAt: null,
        status: nextStatus,
        score: nextScore,
        isAbsent: nextIsAbsent,
        ...(nextComment !== undefined ? { comment: nextComment } : {}),
        isPublished: nextIsPublished,
        publishedEditCount: 0,
        gradeHistory: [],
        updatedAt: nowIso,
      };
      saved = await this.persistence.submissions.create(createdEntity);
    }

    return saved;
  }

  async publishGrades(
    assignmentId: string,
    dto: PublishGradesRequestDto,
    lecturer: PublicUser,
  ): Promise<PublishGradesResultDto> {
    const assignment = await this.findAssignmentOrThrow(assignmentId);
    const cls = await this.findClassOrThrow(assignment.classId);
    this.assertLecturerOrAdminOwner(cls, lecturer);
    this.assertClassOpen(cls);

    const allSubmissions = await this.persistence.submissions.findMany(
      (s) => s.assignmentId === assignment.id,
    );

    const requestedIds =
      dto.submissionIds && dto.submissionIds.length > 0
        ? new Set(dto.submissionIds)
        : null;

    const targets = allSubmissions.filter((sub) => {
      if (sub.isPublished) {
        return false;
      }
      if (!this.isGradedSubmission(sub)) {
        return false;
      }
      if (requestedIds && !requestedIds.has(sub.id)) {
        return false;
      }
      return true;
    });

    const nowIso = new Date().toISOString();
    const publishedSubmissions: SubmissionEntity[] = [];

    for (const sub of targets) {
      const patch: Partial<SubmissionEntity> = {
        isPublished: true,
        status: SubmissionStatus.DA_CO_DIEM,
        updatedAt: nowIso,
      };
      const updated =
        (await this.persistence.submissions.updateById(sub.id, patch)) ?? {
          ...sub,
          ...patch,
        };
      publishedSubmissions.push(updated);
    }

    return {
      publishedCount: publishedSubmissions.length,
      submissions: publishedSubmissions,
    };
  }
}
