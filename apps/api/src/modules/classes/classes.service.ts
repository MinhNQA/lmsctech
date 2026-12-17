import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  type ClassEnrollmentItemDto,
  type ClassEntity,
  type ClassMaterialQuotaDto,
  ClassStatus,
  type ClassWithDetailsDto,
  type CourseEntity,
  type CreateClassRequestDto,
  type EnrollmentEntity,
  type EnrollImportRequestDto,
  type EnrollImportResultDto,
  type EnrollImportRowResult,
  type EnrollStudentRequestDto,
  type LecturerOptionDto,
  MAX_CLASS_SUPPLEMENT_BYTES,
  type MaterialItem,
  type PublicUser,
  type QuizAttemptEntity,
  type QuizEntity,
  QuizStatus,
  type UpdateClassRequestDto,
  type UserEntity,
  UserRole,
  UserStatus,
  type VideoProgressEntity,
} from '@lms/shared';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { resolveUploadRoot } from '../../common/storage/upload-dir.util';
import {
  collectCourseVideos,
  computeClassCompletion,
  extractYearFromTermCode,
  normalizeClassTitle,
} from '../../common/utils/completion.util';
import { validateSupplementFile } from '../../common/utils/file-validation.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';

@Injectable()
export class ClassesService {
  constructor(private readonly persistence: PersistenceRouterService) {}

  private getSupplementsDir(): string {
    return resolve(resolveUploadRoot(), 'supplements');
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

  private assertNotClosed(cls: ClassEntity): void {
    if (cls.status === ClassStatus.CLOSED) {
      throw new BadRequestException({
        code: 'CLASS_CLOSED',
        message: 'Lớp học đã đóng, không thể thay đổi dữ liệu.',
      });
    }
  }

  private async assertClassReadable(
    cls: ClassEntity,
    user: PublicUser,
  ): Promise<void> {
    if (
      user.role === UserRole.ACADEMIC_STAFF ||
      user.role === UserRole.CONTENT_MANAGER ||
      user.role === UserRole.ADMIN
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
      message: 'Bạn không có quyền truy cập lớp học này.',
    });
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

  private computeStudentProgressPercent(
    course: CourseEntity | undefined,
    studentClassProgress: readonly VideoProgressEntity[],
    publishedClassQuizzes: readonly QuizEntity[],
    studentClassAttempts: readonly QuizAttemptEntity[],
  ): number {
    const videos = collectCourseVideos(course);
    if (videos.length === 0 && publishedClassQuizzes.length === 0) {
      return 0;
    }

    const summary = computeClassCompletion(
      videos,
      studentClassProgress,
      publishedClassQuizzes,
      studentClassAttempts,
    );
    return summary.completionPercent;
  }

  private buildClassWithDetails(
    cls: ClassEntity,
    course: CourseEntity | undefined,
    lecturer: UserEntity | undefined,
    enrolledCount: number,
    studentProgressPercent?: number,
  ): ClassWithDetailsDto {
    return {
      ...cls,
      name: normalizeClassTitle(cls.name),
      year: extractYearFromTermCode(cls.termCode, cls.year),
      courseTitle: course?.title ?? '',
      courseCode: course?.code ?? '',
      lecturerName: lecturer?.fullName ?? '',
      enrolledCount,
      ...(studentProgressPercent !== undefined ? { studentProgressPercent } : {}),
    };
  }

  private async enrichSingleClass(
    cls: ClassEntity,
    user?: PublicUser,
  ): Promise<ClassWithDetailsDto> {
    const [course, lecturer, enrolledCount] = await Promise.all([
      this.persistence.courses.findById(cls.courseId),
      this.persistence.users.findById(cls.lecturerId),
      this.persistence.enrollments.count((e) => e.classId === cls.id),
    ]);

    let studentProgressPercent: number | undefined;
    if (user?.role === UserRole.STUDENT) {
      const [progressList, publishedQuizzes, quizAttempts] = await Promise.all([
        this.persistence.videoProgress.findMany(
          (p) => p.classId === cls.id && p.studentId === user.id,
        ),
        this.persistence.quizzes.findMany(
          (q) => q.classId === cls.id && q.status === QuizStatus.PUBLISHED,
        ),
        this.persistence.quizAttempts.findMany(
          (a) => a.classId === cls.id && a.studentId === user.id,
        ),
      ]);
      studentProgressPercent = this.computeStudentProgressPercent(
        course ?? undefined,
        progressList,
        publishedQuizzes,
        quizAttempts,
      );
    }

    return this.buildClassWithDetails(
      cls,
      course ?? undefined,
      lecturer ?? undefined,
      enrolledCount,
      studentProgressPercent,
    );
  }

  private toQuotaDto(cls: ClassEntity): ClassMaterialQuotaDto {
    const materials = cls.supplementaryMaterials ?? [];
    const usedBytes = cls.supplementaryUsedBytes ?? 0;
    return {
      classId: cls.id,
      usedBytes,
      maxBytes: MAX_CLASS_SUPPLEMENT_BYTES,
      remainingBytes: Math.max(0, MAX_CLASS_SUPPLEMENT_BYTES - usedBytes),
      materials,
    };
  }

  private async validateActiveLecturer(lecturerId: string): Promise<UserEntity> {
    const lecturer = await this.persistence.users.findById(lecturerId);
    if (
      !lecturer ||
      lecturer.role !== UserRole.LECTURER ||
      lecturer.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestException({
        code: 'INVALID_LECTURER',
        message: 'Giảng viên không tồn tại hoặc không ở trạng thái hoạt động.',
      });
    }
    return lecturer;
  }

  async list(
    user: PublicUser,
    search?: string,
    termCode?: string,
    status?: ClassStatus,
    year?: number,
  ): Promise<ClassWithDetailsDto[]> {
    const [allClasses, allCourses, allUsers, allEnrollments] = await Promise.all([
      this.persistence.classes.findAll(),
      this.persistence.courses.findAll(),
      this.persistence.users.findAll(),
      this.persistence.enrollments.findAll(),
    ]);

    const courseById = new Map(allCourses.map((c) => [c.id, c]));
    const userById = new Map(allUsers.map((u) => [u.id, u]));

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

    const studentProgressByClass = new Map<string, VideoProgressEntity[]>();
    const publishedQuizzesByClass = new Map<string, QuizEntity[]>();
    const studentAttemptsByClass = new Map<string, QuizAttemptEntity[]>();
    if (user.role === UserRole.STUDENT) {
      const [studentProgress, publishedQuizzes, studentAttempts] =
        await Promise.all([
          this.persistence.videoProgress.findMany(
            (p) => p.studentId === user.id,
          ),
          this.persistence.quizzes.findMany(
            (q) => q.status === QuizStatus.PUBLISHED,
          ),
          this.persistence.quizAttempts.findMany(
            (a) => a.studentId === user.id,
          ),
        ]);

      for (const entry of studentProgress) {
        const list = studentProgressByClass.get(entry.classId) ?? [];
        list.push(entry);
        studentProgressByClass.set(entry.classId, list);
      }
      for (const quiz of publishedQuizzes) {
        const list = publishedQuizzesByClass.get(quiz.classId) ?? [];
        list.push(quiz);
        publishedQuizzesByClass.set(quiz.classId, list);
      }
      for (const attempt of studentAttempts) {
        const list = studentAttemptsByClass.get(attempt.classId) ?? [];
        list.push(attempt);
        studentAttemptsByClass.set(attempt.classId, list);
      }
    }

    const normalizedSearch = search?.trim().toLowerCase();
    const normalizedTerm = termCode?.trim().toLowerCase();

    const filtered = allClasses.filter((cls) => {
      if (user.role === UserRole.STUDENT) {
        if (!studentEnrolledClassIds.has(cls.id)) {
          return false;
        }
      } else if (user.role === UserRole.LECTURER) {
        if (cls.lecturerId !== user.id) {
          return false;
        }
      } else if (
        user.role !== UserRole.ACADEMIC_STAFF &&
        user.role !== UserRole.CONTENT_MANAGER &&
        user.role !== UserRole.ADMIN
      ) {
        return false;
      }

      const resolvedYear = extractYearFromTermCode(cls.termCode, cls.year);
      if (year !== undefined && Number.isInteger(year) && resolvedYear !== year) {
        return false;
      }
      if (normalizedTerm && cls.termCode.toLowerCase() !== normalizedTerm) {
        return false;
      }
      if (status && cls.status !== status) {
        return false;
      }
      if (normalizedSearch) {
        const course = courseById.get(cls.courseId);
        const lecturer = userById.get(cls.lecturerId);
        const haystack = [
          cls.code,
          cls.name,
          cls.termCode,
          String(resolvedYear),
          course?.code ?? '',
          course?.title ?? '',
          lecturer?.fullName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) {
          return false;
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.code.localeCompare(b.code);
    });

    return filtered.map((cls) => {
      const course = courseById.get(cls.courseId);
      const lecturer = userById.get(cls.lecturerId);
      const enrolledCount = enrolledCountByClass.get(cls.id) ?? 0;
      const studentProgressPercent =
        user.role === UserRole.STUDENT
          ? this.computeStudentProgressPercent(
              course,
              studentProgressByClass.get(cls.id) ?? [],
              publishedQuizzesByClass.get(cls.id) ?? [],
              studentAttemptsByClass.get(cls.id) ?? [],
            )
          : undefined;

      return this.buildClassWithDetails(
        cls,
        course,
        lecturer,
        enrolledCount,
        studentProgressPercent,
      );
    });
  }

  async listAvailableYears(user: PublicUser): Promise<number[]> {
    const [allClasses, studentEnrollments] = await Promise.all([
      this.persistence.classes.findAll(),
      user.role === UserRole.STUDENT
        ? this.persistence.enrollments.findMany((e) => e.studentId === user.id)
        : Promise.resolve([]),
    ]);

    const enrolledClassIds = new Set(studentEnrollments.map((e) => e.classId));
    const years = new Set<number>();

    for (const cls of allClasses) {
      if (user.role === UserRole.STUDENT) {
        if (!enrolledClassIds.has(cls.id)) {
          continue;
        }
      } else if (user.role === UserRole.LECTURER) {
        if (cls.lecturerId !== user.id) {
          continue;
        }
      } else if (
        user.role !== UserRole.ACADEMIC_STAFF &&
        user.role !== UserRole.CONTENT_MANAGER &&
        user.role !== UserRole.ADMIN
      ) {
        continue;
      }

      years.add(extractYearFromTermCode(cls.termCode, cls.year));
    }

    return Array.from(years).sort((a, b) => b - a);
  }

  async getById(id: string, user: PublicUser): Promise<ClassWithDetailsDto> {
    const cls = await this.findClassOrThrow(id);
    await this.assertClassReadable(cls, user);
    return this.enrichSingleClass(cls, user);
  }

  async listLecturers(): Promise<LecturerOptionDto[]> {
    const lecturers = await this.persistence.users.findMany(
      (u) => u.role === UserRole.LECTURER && u.status === UserStatus.ACTIVE,
    );

    return lecturers
      .map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async create(dto: CreateClassRequestDto): Promise<ClassWithDetailsDto> {
    const code = dto.code.trim();
    const name = dto.name.trim();
    const termCode = dto.termCode.trim();
    const courseId = dto.courseId.trim();
    const lecturerId = dto.lecturerId.trim();

    if (!code || !name || !termCode) {
      throw new BadRequestException({
        code: 'INVALID_CLASS_DATA',
        message: 'Mã lớp, tên lớp và học kỳ không được để trống.',
      });
    }

    if (!Number.isInteger(dto.maxStudents) || dto.maxStudents < 1) {
      throw new BadRequestException({
        code: 'INVALID_MAX_STUDENTS',
        message: 'Sĩ số tối đa phải là số nguyên lớn hơn hoặc bằng 1.',
      });
    }

    const existingWithCode = await this.persistence.classes.findOne(
      (c) => c.code.toLowerCase() === code.toLowerCase(),
    );
    if (existingWithCode) {
      throw new ConflictException({
        code: 'CLASS_CODE_EXISTS',
        message: 'Mã lớp học đã tồn tại.',
      });
    }

    const course = await this.persistence.courses.findById(courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học.',
      });
    }

    const lecturer = await this.validateActiveLecturer(lecturerId);

    const now = new Date().toISOString();
    const year = extractYearFromTermCode(termCode, dto.year);
    const entity: ClassEntity = {
      id: `cls-${randomUUID()}`,
      code,
      name,
      courseId: course.id,
      subjectCode: course.subjectCode,
      termCode,
      year,
      lecturerId: lecturer.id,
      maxStudents: dto.maxStudents,
      ...(dto.schedule !== undefined ? { schedule: dto.schedule.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() }
        : {}),
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    };

    const created = await this.persistence.classes.create(entity);
    return this.buildClassWithDetails(created, course, lecturer, 0);
  }

  async update(
    id: string,
    dto: UpdateClassRequestDto,
  ): Promise<ClassWithDetailsDto> {
    const existing = await this.findClassOrThrow(id);
    this.assertNotClosed(existing);

    const patch: Partial<ClassEntity> = {
      updatedAt: new Date().toISOString(),
    };

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      if (!trimmedName) {
        throw new BadRequestException({
          code: 'INVALID_CLASS_NAME',
          message: 'Tên lớp học không được để trống.',
        });
      }
      patch.name = trimmedName;
    }

    let nextTermCode = existing.termCode;
    if (dto.termCode !== undefined) {
      const trimmedTerm = dto.termCode.trim();
      if (!trimmedTerm) {
        throw new BadRequestException({
          code: 'INVALID_TERM_CODE',
          message: 'Học kỳ không được để trống.',
        });
      }
      nextTermCode = trimmedTerm;
      patch.termCode = trimmedTerm;
    }

    if (dto.year !== undefined || dto.termCode !== undefined) {
      patch.year = extractYearFromTermCode(
        nextTermCode,
        dto.year !== undefined ? dto.year : undefined,
      );
    }

    if (dto.lecturerId !== undefined) {
      const lecturer = await this.validateActiveLecturer(dto.lecturerId.trim());
      patch.lecturerId = lecturer.id;
    }

    if (dto.maxStudents !== undefined) {
      if (!Number.isInteger(dto.maxStudents) || dto.maxStudents < 1) {
        throw new BadRequestException({
          code: 'INVALID_MAX_STUDENTS',
          message: 'Sĩ số tối đa phải là số nguyên lớn hơn hoặc bằng 1.',
        });
      }
      const currentEnrolled = await this.persistence.enrollments.count(
        (e) => e.classId === existing.id,
      );
      if (dto.maxStudents < currentEnrolled) {
        throw new BadRequestException({
          code: 'CLASS_CAPACITY_TOO_SMALL',
          message: `Không thể giảm sĩ số tối đa (${dto.maxStudents}) xuống nhỏ hơn số sinh viên đã ghi danh (${currentEnrolled}).`,
        });
      }
      patch.maxStudents = dto.maxStudents;
    }

    if (dto.schedule !== undefined) {
      patch.schedule = dto.schedule.trim();
    }

    if (dto.description !== undefined) {
      patch.description = dto.description.trim();
    }

    const updated = await this.persistence.classes.updateById(id, patch);
    if (!updated) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }

    return this.enrichSingleClass(updated);
  }

  async listEnrollments(
    classId: string,
    user: PublicUser,
  ): Promise<ClassEnrollmentItemDto[]> {
    const cls = await this.findClassOrThrow(classId);

    if (
      user.role !== UserRole.ADMIN &&
      user.role !== UserRole.ACADEMIC_STAFF &&
      !(user.role === UserRole.LECTURER && cls.lecturerId === user.id)
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem danh sách sinh viên của lớp học này.',
      });
    }

    const [enrollments, allUsers] = await Promise.all([
      this.persistence.enrollments.findMany((e) => e.classId === classId),
      this.persistence.users.findAll(),
    ]);
    const userById = new Map(allUsers.map((u) => [u.id, u]));

    return enrollments
      .map((enrollment) => {
        const student = userById.get(enrollment.studentId);
        return {
          enrollmentId: enrollment.id,
          studentId: enrollment.studentId,
          studentCode: student?.studentCode ?? '',
          fullName: student?.fullName ?? '',
          email: student?.email ?? '',
          enrolledAt: enrollment.enrolledAt,
        };
      })
      .sort((a, b) => a.studentCode.localeCompare(b.studentCode));
  }

  async enrollStudent(
    classId: string,
    dto: EnrollStudentRequestDto,
  ): Promise<ClassEnrollmentItemDto> {
    const cls = await this.findClassOrThrow(classId);
    this.assertNotClosed(cls);

    const studentId = dto.studentId?.trim();
    const studentCode = dto.studentCode?.trim();

    if (!studentId && !studentCode) {
      throw new BadRequestException({
        code: 'MISSING_STUDENT_IDENTIFIER',
        message: 'Vui lòng cung cấp studentId hoặc studentCode.',
      });
    }

    let student: UserEntity | null = null;
    if (studentId) {
      student = await this.persistence.users.findById(studentId);
    } else if (studentCode) {
      const lowerCode = studentCode.toLowerCase();
      student = await this.persistence.users.findOne(
        (u) =>
          Boolean(u.studentCode) && u.studentCode!.toLowerCase() === lowerCode,
      );
    }

    if (!student) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy tài khoản sinh viên.',
      });
    }

    if (
      student.role !== UserRole.STUDENT ||
      student.status !== UserStatus.ACTIVE
    ) {
      throw new BadRequestException({
        code: 'INVALID_STUDENT',
        message: 'Tài khoản không phải sinh viên đang hoạt động.',
      });
    }

    const existingEnrollment = await this.persistence.enrollments.findOne(
      (e) => e.classId === cls.id && e.studentId === student!.id,
    );
    if (existingEnrollment) {
      throw new ConflictException({
        code: 'ALREADY_ENROLLED',
        message: 'Sinh viên đã ghi danh vào lớp học này.',
      });
    }

    const currentEnrolled = await this.persistence.enrollments.count(
      (e) => e.classId === cls.id,
    );
    if (currentEnrolled >= cls.maxStudents) {
      throw new BadRequestException({
        code: 'CLASS_CAPACITY_EXCEEDED',
        message: `Lớp học đã đạt sĩ số tối đa (${cls.maxStudents}).`,
        details: {
          currentEnrolled,
          maxStudents: cls.maxStudents,
        },
      });
    }

    const entity: EnrollmentEntity = {
      id: `enr-${randomUUID()}`,
      classId: cls.id,
      studentId: student.id,
      enrolledAt: new Date().toISOString(),
    };

    const created = await this.persistence.enrollments.create(entity);
    return {
      enrollmentId: created.id,
      studentId: student.id,
      studentCode: student.studentCode ?? '',
      fullName: student.fullName,
      email: student.email,
      enrolledAt: created.enrolledAt,
    };
  }

  async removeEnrollment(
    classId: string,
    studentId: string,
  ): Promise<{ removed: true }> {
    const cls = await this.findClassOrThrow(classId);
    this.assertNotClosed(cls);

    const existing = await this.persistence.enrollments.findOne(
      (e) => e.classId === classId && e.studentId === studentId,
    );
    if (!existing) {
      throw new NotFoundException({
        code: 'ENROLLMENT_NOT_FOUND',
        message: 'Không tìm thấy bản ghi ghi danh của sinh viên trong lớp này.',
      });
    }

    await this.persistence.enrollments.deleteById(existing.id);
    return { removed: true };
  }

  async enrollImport(
    classId: string,
    dto: EnrollImportRequestDto,
  ): Promise<EnrollImportResultDto> {
    const cls = await this.findClassOrThrow(classId);
    this.assertNotClosed(cls);

    const [allUsers, classEnrollments] = await Promise.all([
      this.persistence.users.findAll(),
      this.persistence.enrollments.findMany((e) => e.classId === classId),
    ]);

    const userByStudentCode = new Map<string, UserEntity>();
    for (const u of allUsers) {
      if (u.studentCode) {
        userByStudentCode.set(u.studentCode.toLowerCase(), u);
      }
    }

    const alreadyEnrolledIds = new Set(
      classEnrollments.map((e) => e.studentId),
    );
    const currentEnrolled = classEnrollments.length;
    const remainingSlots = Math.max(0, cls.maxStudents - currentEnrolled);

    const seenCodes = new Set<string>();
    const rows: EnrollImportRowResult[] = [];
    const preparedStudents: UserEntity[] = [];

    const inputRows = dto.rows ?? [];
    for (let idx = 0; idx < inputRows.length; idx += 1) {
      const rawRow = inputRows[idx];
      const rowNumber = rawRow.rowNumber ?? idx + 1;
      const studentCode = (rawRow.studentCode ?? '').trim();
      const errors: string[] = [];
      let matchedUser: UserEntity | undefined;

      if (!studentCode) {
        errors.push('Thiếu mã sinh viên (studentCode).');
      } else {
        const lowerCode = studentCode.toLowerCase();
        if (seenCodes.has(lowerCode)) {
          errors.push(
            `Mã sinh viên "${studentCode}" bị trùng trong danh sách import.`,
          );
        } else {
          seenCodes.add(lowerCode);
          matchedUser = userByStudentCode.get(lowerCode);
          if (!matchedUser) {
            errors.push(`Không tìm thấy sinh viên với mã "${studentCode}".`);
          } else if (
            matchedUser.role !== UserRole.STUDENT ||
            matchedUser.status !== UserStatus.ACTIVE
          ) {
            errors.push(
              `Tài khoản "${studentCode}" không phải sinh viên đang hoạt động.`,
            );
          } else if (alreadyEnrolledIds.has(matchedUser.id)) {
            errors.push(
              `Sinh viên "${studentCode}" đã ghi danh vào lớp học này.`,
            );
          }
        }
      }

      if (errors.length === 0 && matchedUser) {
        if (preparedStudents.length >= remainingSlots) {
          errors.push('Vượt sĩ số tối đa của lớp');
        } else {
          preparedStudents.push(matchedUser);
        }
      }

      rows.push({
        rowNumber,
        studentCode,
        ...(matchedUser
          ? { studentId: matchedUser.id, fullName: matchedUser.fullName }
          : {}),
        valid: errors.length === 0,
        errors,
      });
    }

    const dryRun = dto.dryRun !== false;
    const errorCount = rows.filter((r) => !r.valid).length;
    const validCount = rows.length - errorCount;

    if (dryRun || errorCount > 0) {
      return {
        dryRun,
        totalRows: rows.length,
        validCount,
        errorCount,
        enrolledCount: 0,
        currentEnrolled,
        maxStudents: cls.maxStudents,
        rows,
      };
    }

    const now = new Date().toISOString();
    for (const student of preparedStudents) {
      await this.persistence.enrollments.create({
        id: `enr-${randomUUID()}`,
        classId: cls.id,
        studentId: student.id,
        enrolledAt: now,
      });
    }

    return {
      dryRun: false,
      totalRows: rows.length,
      validCount,
      errorCount: 0,
      enrolledCount: preparedStudents.length,
      currentEnrolled: currentEnrolled + preparedStudents.length,
      maxStudents: cls.maxStudents,
      rows,
    };
  }

  async getMaterials(
    classId: string,
    user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    const cls = await this.findClassOrThrow(classId);
    await this.assertClassReadable(cls, user);
    return this.toQuotaDto(cls);
  }

  async uploadMaterial(
    classId: string,
    file: Express.Multer.File,
    title: string | undefined,
    chapterId: string | undefined,
    user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    const cls = await this.findClassOrThrow(classId);
    this.assertNotClosed(cls);
    this.assertLecturerOrAdminOwner(cls, user);

    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Vui lòng chọn tệp tài liệu để tải lên.',
      });
    }

    const validated = validateSupplementFile({
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      buffer: file.buffer,
    });

    const currentUsed = cls.supplementaryUsedBytes ?? 0;
    if (currentUsed + validated.sizeBytes > MAX_CLASS_SUPPLEMENT_BYTES) {
      const remainingBytes = Math.max(
        0,
        MAX_CLASS_SUPPLEMENT_BYTES - currentUsed,
      );
      throw new PayloadTooLargeException({
        code: 'CLASS_QUOTA_EXCEEDED',
        message:
          'Dung lượng tài liệu bổ sung vượt quá giới hạn tối đa 500MB của lớp học.',
        details: {
          usedBytes: currentUsed,
          maxBytes: MAX_CLASS_SUPPLEMENT_BYTES,
          remainingBytes,
        },
      });
    }

    const supplementsDir = this.getSupplementsDir();
    await mkdir(supplementsDir, { recursive: true });
    const storedFilename = `${randomUUID()}${validated.extension}`;
    const diskPath = resolve(supplementsDir, storedFilename);
    await writeFile(diskPath, file.buffer);

    const trimmedChapterId = chapterId?.trim();
    const material: MaterialItem = {
      id: `mat-${randomUUID()}`,
      title: title?.trim() || file.originalname,
      url: `/uploads/supplements/${storedFilename}`,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      downloadCount: 0,
      uploadedBy: user.id,
      ...(trimmedChapterId ? { chapterId: trimmedChapterId } : {}),
      uploadedAt: new Date().toISOString(),
    };

    const nextMaterials = [...(cls.supplementaryMaterials ?? []), material];
    const nextUsedBytes = currentUsed + validated.sizeBytes;

    const updated = await this.persistence.classes.updateById(cls.id, {
      supplementaryMaterials: nextMaterials,
      supplementaryUsedBytes: nextUsedBytes,
      updatedAt: new Date().toISOString(),
    });

    return this.toQuotaDto(updated ?? { ...cls, supplementaryMaterials: nextMaterials, supplementaryUsedBytes: nextUsedBytes });
  }

  async deleteMaterial(
    classId: string,
    materialId: string,
    user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    const cls = await this.findClassOrThrow(classId);
    this.assertNotClosed(cls);
    this.assertLecturerOrAdminOwner(cls, user);

    const materials = cls.supplementaryMaterials ?? [];
    const target = materials.find((m) => m.id === materialId);
    if (!target) {
      throw new NotFoundException({
        code: 'MATERIAL_NOT_FOUND',
        message: 'Không tìm thấy tài liệu bổ sung.',
      });
    }

    if (target.url) {
      const filename = basename(target.url);
      if (filename) {
        const diskPath = resolve(this.getSupplementsDir(), filename);
        await unlink(diskPath).catch(() => undefined);
      }
    }

    const nextMaterials = materials.filter((m) => m.id !== materialId);
    const nextUsedBytes = nextMaterials.reduce(
      (sum, item) => sum + (item.sizeBytes ?? 0),
      0,
    );

    const updated = await this.persistence.classes.updateById(cls.id, {
      supplementaryMaterials: nextMaterials,
      supplementaryUsedBytes: nextUsedBytes,
      updatedAt: new Date().toISOString(),
    });

    return this.toQuotaDto(updated ?? { ...cls, supplementaryMaterials: nextMaterials, supplementaryUsedBytes: nextUsedBytes });
  }
}
