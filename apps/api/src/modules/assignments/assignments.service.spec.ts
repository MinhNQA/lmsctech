import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  AuditAction,
  ClassStatus,
  CourseStatus,
  type PublicUser,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.service';
import {
  AssignmentsService,
  type UploadedSubmissionFile,
} from './assignments.service';

const PDF_MAGIC_BUFFER = Buffer.from([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34,
]);

function makePdfFile(name = 'bai-tap.pdf'): UploadedSubmissionFile {
  return {
    originalname: name,
    mimetype: 'application/pdf',
    size: PDF_MAGIC_BUFFER.length,
    buffer: PDF_MAGIC_BUFFER,
  };
}

describe('AssignmentsService', () => {
  let persistence: PersistenceRouterService;
  let auditService: AuditService;
  let assignmentsService: AssignmentsService;
  let lecturer1: PublicUser;
  let lecturer2: PublicUser;
  let staffUser: PublicUser;
  let student1: PublicUser;
  let student2: PublicUser;
  let outsiderStudent: PublicUser;
  let tempUploadDir: string;
  let originalUploadDir: string | undefined;

  const openClassId = 'cls-open-1';
  const closedClassId = 'cls-closed-1';

  beforeEach(async () => {
    originalUploadDir = process.env.UPLOAD_DIR;
    tempUploadDir = mkdtempSync(join(tmpdir(), 'lms-assignments-test-'));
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
    auditService = new AuditService(persistence);
    assignmentsService = new AssignmentsService(persistence, auditService);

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

    lecturer1 = await createUser(
      'usr-gv-1',
      'gv1',
      UserRole.LECTURER,
      'Giảng viên Một',
    );
    lecturer2 = await createUser(
      'usr-gv-2',
      'gv2',
      UserRole.LECTURER,
      'Giảng viên Hai',
    );
    staffUser = await createUser(
      'usr-staff-1',
      'giaovu1',
      UserRole.ACADEMIC_STAFF,
      'Giáo vụ Một',
    );
    student1 = await createUser(
      'usr-sv-1',
      'sv1',
      UserRole.STUDENT,
      'Sinh viên Một',
      'SV001',
    );
    student2 = await createUser(
      'usr-sv-2',
      'sv2',
      UserRole.STUDENT,
      'Sinh viên Hai',
      'SV002',
    );
    outsiderStudent = await createUser(
      'usr-sv-3',
      'sv3',
      UserRole.STUDENT,
      'Sinh viên Ba',
      'SV003',
    );

    await persistence.courses.create({
      id: 'crs-1',
      code: 'IT101',
      title: 'Nhập môn Lập trình',
      subjectCode: 'IT101',
      subjectName: 'Tin học cơ sở',
      credits: 3,
      status: CourseStatus.PUBLISHED,
      chapters: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.classes.create({
      id: openClassId,
      code: 'IT101-01',
      name: 'Lớp IT101 Nhóm 1',
      courseId: 'crs-1',
      subjectCode: 'IT101',
      termCode: '2026A',
      lecturerId: lecturer1.id,
      maxStudents: 50,
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.classes.create({
      id: closedClassId,
      code: 'IT101-02',
      name: 'Lớp IT101 Đã Đóng',
      courseId: 'crs-1',
      subjectCode: 'IT101',
      termCode: '2026A',
      lecturerId: lecturer1.id,
      maxStudents: 50,
      status: ClassStatus.CLOSED,
      closedAt: now,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: now,
      updatedAt: now,
    });

    await persistence.enrollments.create({
      id: 'enr-1',
      classId: openClassId,
      studentId: student1.id,
      enrolledAt: now,
    });
    await persistence.enrollments.create({
      id: 'enr-2',
      classId: openClassId,
      studentId: student2.id,
      enrolledAt: now,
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

  async function createFutureAssignment(hoursAhead = 24) {
    const now = Date.now();
    return assignmentsService.create(
      {
        classId: openClassId,
        title: 'Bài tập 1',
        description: 'Nộp báo cáo PDF',
        openAt: new Date(now - 60_000).toISOString(),
        deadline: new Date(now + hoursAhead * 3_600_000).toISOString(),
      },
      lecturer1,
    );
  }

  describe('create / update / scoping (UC11, BR-01, BR-25)', () => {
    it('rejects invalid deadlines and closed classes', async () => {
      const now = Date.now();
      await expect(
        assignmentsService.create(
          {
            classId: openClassId,
            title: 'Invalid',
            description: 'Test',
            openAt: new Date(now + 7200_000).toISOString(),
            deadline: new Date(now + 3600_000).toISOString(),
          },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assignmentsService.create(
          {
            classId: openClassId,
            title: 'Past deadline',
            description: 'Test',
            openAt: new Date(now - 7200_000).toISOString(),
            deadline: new Date(now - 3600_000).toISOString(),
          },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assignmentsService.create(
          {
            classId: closedClassId,
            title: 'Closed class',
            description: 'Test',
            openAt: new Date(now - 60_000).toISOString(),
            deadline: new Date(now + 3600_000).toISOString(),
          },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assignmentsService.create(
          {
            classId: openClassId,
            title: 'Unassigned lecturer',
            description: 'Test',
            openAt: new Date(now - 60_000).toISOString(),
            deadline: new Date(now + 3600_000).toISOString(),
          },
          lecturer2,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('scopes assignment list and detail by user role', async () => {
      const created = await createFutureAssignment();

      const gv1List = await assignmentsService.list(lecturer1);
      const gv2List = await assignmentsService.list(lecturer2);
      const staffList = await assignmentsService.list(staffUser);
      const sv1List = await assignmentsService.list(student1);
      const sv3List = await assignmentsService.list(outsiderStudent);

      expect(gv1List).toHaveLength(1);
      expect(gv1List[0].enrolledCount).toBe(2);
      expect(gv2List).toHaveLength(0);
      expect(staffList).toHaveLength(1);
      expect(sv1List).toHaveLength(1);
      expect(sv1List[0].mySubmission).toBeNull();
      expect(sv3List).toHaveLength(0);

      await expect(
        assignmentsService.getById(created.id, outsiderStudent),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('submit (UC12, BR-19, BR-20, NFR-REL-05)', () => {
    it('allows single submit, stores file in uploads/submissions, and enforces BR-19 + idempotency', async () => {
      const assignment = await createFutureAssignment();

      const first = await assignmentsService.submit(
        assignment.id,
        makePdfFile('Bai Lam SV1.pdf'),
        student1,
        'idem-key-1',
      );

      expect(first.status).toBe(SubmissionStatus.DA_NOP);
      expect(first.fileUrl).toMatch(/^\/uploads\/submissions\/.+\.pdf$/);
      expect(first.fileName).toBe('Bai Lam SV1.pdf');

      const submissionsDir = join(tempUploadDir, 'submissions');
      expect(existsSync(submissionsDir)).toBe(true);
      expect(readdirSync(submissionsDir)).toHaveLength(1);

      const retried = await assignmentsService.submit(
        assignment.id,
        makePdfFile('Bai Lam SV1.pdf'),
        student1,
        'idem-key-1',
      );
      expect(retried.id).toBe(first.id);
      expect(retried.fileUrl).toBe(first.fileUrl);
      expect(readdirSync(submissionsDir)).toHaveLength(1);

      await expect(
        assignmentsService.submit(
          assignment.id,
          makePdfFile('Bai Lam SV1 v2.pdf'),
          student1,
          'idem-key-2',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('enforces hard deadline lock (BR-20)', async () => {
      const now = Date.now();
      const pastAssignment = await persistence.assignments.create({
        id: 'asg-past-1',
        classId: openClassId,
        title: 'Quá hạn',
        description: 'Expired',
        attachments: [],
        openAt: new Date(now - 7200_000).toISOString(),
        deadline: new Date(now - 1_000).toISOString(),
        createdAt: new Date(now - 7200_000).toISOString(),
        updatedAt: new Date(now - 7200_000).toISOString(),
      });

      await expect(
        assignmentsService.submit(
          pastAssignment.id,
          makePdfFile(),
          student1,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('computes ChoCham display status when submitted and past deadline', () => {
      const now = Date.now();
      const pastDeadline = new Date(now - 10_000).toISOString();
      const status = assignmentsService.computeDisplayStatus(
        {
          isPublished: false,
          submittedAt: new Date(now - 60_000).toISOString(),
        },
        pastDeadline,
        now,
      );
      expect(status).toBe(SubmissionStatus.CHO_CHAM);
    });
  });

  describe('grading, BR-21, BR-22, BR-23, non-submitter grading', () => {
    it('enforces 0-10 score bounds (BR-21) and masks unpublished grades from students (BR-22)', async () => {
      const assignment = await createFutureAssignment();
      const sub = await assignmentsService.submit(
        assignment.id,
        makePdfFile(),
        student1,
      );

      await expect(
        assignmentsService.gradeBySubmissionId(
          sub.id,
          { score: -0.5 },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assignmentsService.gradeBySubmissionId(
          sub.id,
          { score: 10.1 },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        assignmentsService.gradeBySubmissionId(
          sub.id,
          { isAbsent: false },
          lecturer1,
        ),
      ).rejects.toThrow(BadRequestException);

      const gradedDraft = await assignmentsService.gradeBySubmissionId(
        sub.id,
        { score: 8.5, comment: 'Tốt lắm' },
        lecturer1,
      );
      expect(gradedDraft.score).toBe(8.5);
      expect(gradedDraft.isPublished).toBe(false);

      const studentViewBeforePublish = await assignmentsService.getById(
        assignment.id,
        student1,
      );
      expect(studentViewBeforePublish.mySubmission?.score).toBeNull();
      expect(studentViewBeforePublish.mySubmission?.comment).toBeUndefined();
      expect(studentViewBeforePublish.mySubmission?.isAbsent).toBe(false);
      expect(studentViewBeforePublish.mySubmission?.gradeHistory).toEqual([]);
      expect(studentViewBeforePublish.mySubmission?.status).toBe(
        SubmissionStatus.DA_NOP,
      );

      const publishRes = await assignmentsService.publishGrades(
        assignment.id,
        {},
        lecturer1,
      );
      expect(publishRes.publishedCount).toBe(1);

      const studentViewAfterPublish = await assignmentsService.getById(
        assignment.id,
        student1,
      );
      expect(studentViewAfterPublish.mySubmission?.score).toBe(8.5);
      expect(studentViewAfterPublish.mySubmission?.comment).toBe('Tốt lắm');
      expect(studentViewAfterPublish.mySubmission?.status).toBe(
        SubmissionStatus.DA_CO_DIEM,
      );
    });

    it('enforces BR-23 audited regrade (1st & 2nd edit without reason allowed; 3rd requires reason + emits AuditAction.GRADE_EDITED)', async () => {
      const assignment = await createFutureAssignment();
      const sub = await assignmentsService.submit(
        assignment.id,
        makePdfFile(),
        student1,
      );

      await assignmentsService.gradeBySubmissionId(
        sub.id,
        { score: 7, comment: 'Lần đầu', publish: true },
        lecturer1,
      );

      const edit1 = await assignmentsService.gradeBySubmissionId(
        sub.id,
        { score: 7.5, comment: 'Sửa 1' },
        lecturer1,
        '127.0.0.1',
      );
      expect(edit1.publishedEditCount).toBe(1);
      expect(edit1.gradeHistory).toHaveLength(1);

      const edit2 = await assignmentsService.gradeBySubmissionId(
        sub.id,
        { score: 8, comment: 'Sửa 2' },
        lecturer1,
        '127.0.0.1',
      );
      expect(edit2.publishedEditCount).toBe(2);
      expect(edit2.gradeHistory).toHaveLength(2);

      await expect(
        assignmentsService.gradeBySubmissionId(
          sub.id,
          { score: 9 },
          lecturer1,
          '127.0.0.1',
        ),
      ).rejects.toThrow(BadRequestException);

      const edit3 = await assignmentsService.gradeBySubmissionId(
        sub.id,
        { score: 9, comment: 'Sửa 3', reason: 'Phúc khảo bài làm' },
        lecturer1,
        '127.0.0.1',
      );
      expect(edit3.publishedEditCount).toBe(3);
      expect(edit3.score).toBe(9);
      expect(edit3.gradeHistory).toHaveLength(3);
      expect(edit3.gradeHistory[2].reason).toBe('Phúc khảo bài làm');

      const audits = await persistence.auditLogs.findMany(
        (a) => a.targetId === sub.id && a.action === AuditAction.GRADE_EDITED,
      );
      expect(audits).toHaveLength(3);
      expect(audits[2].reason).toBe('Phúc khảo bài làm');
      expect(audits[2].oldValue).toMatchObject({ score: 8 });
      expect(audits[2].newValue).toMatchObject({ score: 9 });
    });

    it('grades non-submitter as Vắng (isAbsent: true, score: null) and builds grading board', async () => {
      const assignment = await createFutureAssignment();
      await assignmentsService.submit(assignment.id, makePdfFile(), student1);

      const absentGrade = await assignmentsService.gradeForStudent(
        assignment.id,
        student2.id,
        { isAbsent: true, score: 5, comment: 'Vắng mặt', publish: true },
        lecturer1,
      );
      expect(absentGrade.isAbsent).toBe(true);
      expect(absentGrade.score).toBeNull();
      expect(absentGrade.submittedAt).toBeNull();
      expect(absentGrade.status).toBe(SubmissionStatus.DA_CO_DIEM);

      const board = await assignmentsService.getGradingBoard(
        assignment.id,
        lecturer1,
      );
      expect(board.rows).toHaveLength(2);
      const row2 = board.rows.find((r) => r.studentId === student2.id);
      expect(row2?.submission?.isAbsent).toBe(true);
      expect(row2?.submission?.score).toBeNull();

      const sv2View = await assignmentsService.getById(
        assignment.id,
        student2,
      );
      expect(sv2View.mySubmission?.isAbsent).toBe(true);
      expect(sv2View.mySubmission?.score).toBeNull();
      expect(sv2View.mySubmission?.status).toBe(SubmissionStatus.DA_CO_DIEM);
    });
  });
});
