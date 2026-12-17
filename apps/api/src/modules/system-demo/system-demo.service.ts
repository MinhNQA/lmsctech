import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  AttemptStatus,
  AuditAction,
  ClassPostType,
  ClassStatus,
  CourseStatus,
  DEMO_DEFAULT_PASSWORD,
  type DemoSnapshotPayload,
  QuizStatus,
  SubmissionStatus,
  type SystemStateDto,
  UserRole,
  UserStatus,
} from '@lms/shared';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { hashPassword } from '../auth/password.util';
import { SyncSnapshotDto } from './dto/sync-snapshot.dto';
import { UpdateSystemConfigDto } from './dto/update-system-config.dto';

@Injectable()
export class SystemDemoService {
  constructor(private readonly persistence: PersistenceRouterService) {}

  private isDemoControlEnabled(): boolean {
    return process.env.DEMO_CONTROL_ENABLED !== 'false';
  }

  private assertDemoControlEnabled(): void {
    if (!this.isDemoControlEnabled()) {
      throw new ForbiddenException({
        code: 'DEMO_CONTROL_DISABLED',
        message: 'Chức năng điều khiển demo hiện đang bị tắt.',
      });
    }
  }

  async getState(): Promise<SystemStateDto> {
    return this.persistence.getSystemState(this.isDemoControlEnabled());
  }

  async updateConfig(dto: UpdateSystemConfigDto): Promise<SystemStateDto> {
    this.assertDemoControlEnabled();

    if (dto.dbEnabled !== undefined) {
      await this.persistence.setDbEnabled(dto.dbEnabled, dto.mongoUri);
    }

    if (dto.runtimeMode !== undefined) {
      this.persistence.setRuntimeMode(dto.runtimeMode);
    }

    return this.getState();
  }

  async getSnapshot(): Promise<DemoSnapshotPayload> {
    return this.persistence.exportSnapshot();
  }

  async syncSnapshot(dto: SyncSnapshotDto): Promise<SystemStateDto> {
    this.assertDemoControlEnabled();
    await this.persistence.importSnapshot(dto);
    return this.getState();
  }

  async resetData(): Promise<SystemStateDto> {
    this.assertDemoControlEnabled();
    await this.persistence.resetAllData();
    return this.getState();
  }

  async seedBaseline(): Promise<SystemStateDto> {
    this.assertDemoControlEnabled();
    await this.persistence.resetAllData();

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const pastIso = (daysAgo: number) =>
      new Date(nowMs - daysAgo * 24 * 60 * 60 * 1000).toISOString();
    const futureIso = (daysAhead: number) =>
      new Date(nowMs + daysAhead * 24 * 60 * 60 * 1000).toISOString();

    const defaultPasswordHash = await hashPassword(DEMO_DEFAULT_PASSWORD);

    const demoUsers = [
      {
        id: 'usr-admin-01',
        username: 'admin',
        email: 'admin@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Quản trị hệ thống',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(10),
        updatedAt: pastIso(10),
      },
      {
        id: 'usr-staff-01',
        username: 'giaovu',
        email: 'giaovu@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Phạm Hoàng Dũng',
        role: UserRole.ACADEMIC_STAFF,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(9),
        updatedAt: pastIso(9),
      },
      {
        id: 'usr-content-01',
        username: 'qlnd',
        email: 'qlnd@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Lê Minh Châu',
        role: UserRole.CONTENT_MANAGER,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(8),
        updatedAt: pastIso(8),
      },
      {
        id: 'usr-lecturer-01',
        username: 'gv.an',
        email: 'gv.an@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'TS. Trần Thị An',
        role: UserRole.LECTURER,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(7),
        updatedAt: pastIso(7),
      },
      {
        id: 'usr-student-01',
        username: 'sv.minh',
        email: 'sv.minh@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Nguyễn Quang Minh',
        role: UserRole.STUDENT,
        studentCode: 'SV001',
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(6),
        updatedAt: pastIso(6),
      },
      {
        id: 'usr-student-02',
        username: 'sv.lan',
        email: 'sv.lan@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Trần Ngọc Lan',
        role: UserRole.STUDENT,
        studentCode: 'SV002',
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(5),
        updatedAt: pastIso(5),
      },
      {
        id: 'usr-student-03',
        username: 'sv.hung',
        email: 'sv.hung@ctech.edu.vn',
        passwordHash: defaultPasswordHash,
        fullName: 'Lê Quốc Hùng',
        role: UserRole.STUDENT,
        studentCode: 'SV003',
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        createdAt: pastIso(4),
        updatedAt: pastIso(4),
      },
    ];

    for (const user of demoUsers) {
      await this.persistence.users.create(user);
    }

    await this.persistence.courses.create({
      id: 'crs-web101',
      code: 'CTECH-WEB101',
      title: 'Phát triển Ứng dụng Web Hiện đại',
      subjectCode: 'WEB101',
      subjectName: 'Công nghệ Web',
      credits: 3,
      description:
        'Khóa học HTML5, CSS3, TypeScript và kiến trúc REST API cho sinh viên CTech.',
      status: CourseStatus.PUBLISHED,
      chapters: [
        {
          id: 'chp-web101-1',
          title: 'Chương 1: Kiến trúc Web & HTTP',
          order: 1,
          lessons: [
            {
              id: 'lsn-web101-1',
              title: 'Bài 1: Mô hình Client-Server & Giao thức HTTP',
              order: 1,
              videos: [
                {
                  id: 'vid-web101-1',
                  title: 'Video 1.1: Tổng quan Client-Server',
                  url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
                  durationSec: 100,
                  viewCount: 12,
                },
                {
                  id: 'vid-web101-2',
                  title: 'Video 1.2: Request, Response & Status Codes',
                  url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
                  durationSec: 100,
                  viewCount: 9,
                },
              ],
              materials: [
                {
                  id: 'mat-web101-1',
                  title: 'Slide Chương 1 - HTTP & REST.pdf',
                  url: '/uploads/samples/chuong-1-http-rest.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 312000,
                  downloadCount: 15,
                  uploadedBy: 'usr-content-01',
                  chapterId: 'chp-web101-1',
                  uploadedAt: pastIso(6),
                },
              ],
            },
          ],
        },
        {
          id: 'chp-web101-2',
          title: 'Chương 2: Đọc hiểu Tài liệu & Thực hành CSS Grid',
          order: 2,
          lessons: [
            {
              id: 'lsn-web101-2',
              title: 'Bài 2: Tài liệu tham khảo (Không có video)',
              order: 1,
              videos: [],
              materials: [
                {
                  id: 'mat-web101-2',
                  title: 'Tài liệu CSS Grid Cheat Sheet.pdf',
                  url: '/uploads/samples/css-grid-cheatsheet.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 185000,
                  downloadCount: 7,
                  uploadedBy: 'usr-content-01',
                  chapterId: 'chp-web101-2',
                  uploadedAt: pastIso(5),
                },
              ],
            },
          ],
        },
      ],
      createdAt: pastIso(7),
      updatedAt: pastIso(5),
    });

    await this.persistence.courses.create({
      id: 'crs-db201',
      code: 'CTECH-DB201',
      title: 'Cơ sở Dữ liệu & NoSQL',
      subjectCode: 'DB201',
      subjectName: 'Hệ quản trị Cơ sở dữ liệu',
      credits: 3,
      description:
        'Thiết kế lược đồ dữ liệu, chỉ mục, truy vấn tối ưu và MongoDB thực chiến.',
      status: CourseStatus.PUBLISHED,
      chapters: [
        {
          id: 'chp-db201-1',
          title: 'Chương 1: Mô hình Dữ liệu & Indexing',
          order: 1,
          lessons: [
            {
              id: 'lsn-db201-1',
              title: 'Bài 1: Thiết kế Schema & Chỉ mục duy nhất',
              order: 1,
              videos: [
                {
                  id: 'vid-db201-1',
                  title: 'Video 1.1: B-Tree & Compound Indexes',
                  url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
                  durationSec: 180,
                  viewCount: 20,
                },
              ],
              materials: [
                {
                  id: 'mat-db201-1',
                  title: 'Slide Chương 1 - Indexing.pdf',
                  url: '/uploads/samples/db201-indexing.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 420000,
                  downloadCount: 18,
                  uploadedBy: 'usr-content-01',
                  chapterId: 'chp-db201-1',
                  uploadedAt: pastIso(7),
                },
              ],
            },
          ],
        },
      ],
      createdAt: pastIso(8),
      updatedAt: pastIso(6),
    });

    await this.persistence.classes.create({
      id: 'cls-web101-01',
      code: 'WEB2601',
      name: 'Phát triển Web',
      courseId: 'crs-web101',
      subjectCode: 'WEB101',
      termCode: '2026-HK1',
      year: 2026,
      lecturerId: 'usr-lecturer-01',
      maxStudents: 45,
      schedule: 'Thứ 2 (07:30 - 10:00), Phòng A201',
      description: 'Lớp Phát triển Ứng dụng Web khóa 2026.',
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: pastIso(6),
      updatedAt: pastIso(5),
    });

    await this.persistence.classes.create({
      id: 'cls-db201-ready',
      code: 'DB2601',
      name: 'Cơ sở Dữ liệu',
      courseId: 'crs-db201',
      subjectCode: 'DB201',
      termCode: '2026-HK1',
      year: 2026,
      lecturerId: 'usr-lecturer-01',
      maxStudents: 40,
      schedule: 'Thứ 4 (13:30 - 16:00), Phòng B302',
      description: 'Lớp Cơ sở Dữ liệu & NoSQL khóa 2026.',
      status: ClassStatus.OPEN,
      closedAt: null,
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: pastIso(7),
      updatedAt: pastIso(2),
    });

    await this.persistence.classes.create({
      id: 'cls-db2502-closed',
      code: 'DB2502',
      name: 'Cơ sở Dữ liệu',
      courseId: 'crs-db201',
      subjectCode: 'DB201',
      termCode: '2025-HK2',
      year: 2025,
      lecturerId: 'usr-lecturer-01',
      maxStudents: 40,
      schedule: 'Thứ 6 (07:30 - 10:00), Phòng B201',
      description: 'Lớp Cơ sở Dữ liệu năm học 2025 đã đóng lớp.',
      status: ClassStatus.CLOSED,
      closedAt: pastIso(90),
      supplementaryUsedBytes: 0,
      supplementaryMaterials: [],
      createdAt: pastIso(120),
      updatedAt: pastIso(90),
    });

    const enrollments = [
      {
        id: 'enr-web101-01',
        classId: 'cls-web101-01',
        studentId: 'usr-student-01',
        enrolledAt: pastIso(5),
      },
      {
        id: 'enr-web101-02',
        classId: 'cls-web101-01',
        studentId: 'usr-student-02',
        enrolledAt: pastIso(5),
      },
      {
        id: 'enr-web101-03',
        classId: 'cls-web101-01',
        studentId: 'usr-student-03',
        enrolledAt: pastIso(4),
      },
      {
        id: 'enr-db201-01',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-01',
        enrolledAt: pastIso(6),
      },
      {
        id: 'enr-db201-02',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-02',
        enrolledAt: pastIso(6),
      },
      {
        id: 'enr-db2502-01',
        classId: 'cls-db2502-closed',
        studentId: 'usr-student-01',
        enrolledAt: pastIso(115),
      },
      {
        id: 'enr-db2502-02',
        classId: 'cls-db2502-closed',
        studentId: 'usr-student-02',
        enrolledAt: pastIso(115),
      },
    ];

    for (const enrollment of enrollments) {
      await this.persistence.enrollments.create(enrollment);
    }

    // Chapter 1 watch progress: sv.minh = 85% (100+70 / 200), sv.lan = 60% (60+60 / 200)
    const videoProgressRecords = [
      {
        id: 'vp-minh-web101-1',
        studentId: 'usr-student-01',
        classId: 'cls-web101-01',
        courseId: 'crs-web101',
        chapterId: 'chp-web101-1',
        videoId: 'vid-web101-1',
        durationSec: 100,
        watchedIntervals: [[0, 100] as [number, number]],
        watchedSec: 100,
        percent: 100,
        lastPositionSec: 100,
        updatedAt: pastIso(2),
      },
      {
        id: 'vp-minh-web101-2',
        studentId: 'usr-student-01',
        classId: 'cls-web101-01',
        courseId: 'crs-web101',
        chapterId: 'chp-web101-1',
        videoId: 'vid-web101-2',
        durationSec: 100,
        watchedIntervals: [[0, 70] as [number, number]],
        watchedSec: 70,
        percent: 70,
        lastPositionSec: 70,
        updatedAt: pastIso(2),
      },
      {
        id: 'vp-lan-web101-1',
        studentId: 'usr-student-02',
        classId: 'cls-web101-01',
        courseId: 'crs-web101',
        chapterId: 'chp-web101-1',
        videoId: 'vid-web101-1',
        durationSec: 100,
        watchedIntervals: [[0, 60] as [number, number]],
        watchedSec: 60,
        percent: 60,
        lastPositionSec: 60,
        updatedAt: pastIso(2),
      },
      {
        id: 'vp-lan-web101-2',
        studentId: 'usr-student-02',
        classId: 'cls-web101-01',
        courseId: 'crs-web101',
        chapterId: 'chp-web101-1',
        videoId: 'vid-web101-2',
        durationSec: 100,
        watchedIntervals: [[0, 60] as [number, number]],
        watchedSec: 60,
        percent: 60,
        lastPositionSec: 60,
        updatedAt: pastIso(2),
      },
    ];

    for (const vp of videoProgressRecords) {
      await this.persistence.videoProgress.create(vp);
    }

    const quizzes = [
      {
        id: 'qiz-web101-1',
        classId: 'cls-web101-01',
        chapterId: 'chp-web101-1',
        title: 'Trắc nghiệm Chương 1: Giao thức HTTP & REST',
        description: 'Hoàn thành khi đạt > 50% số câu đúng.',
        status: QuizStatus.PUBLISHED,
        durationMin: 15,
        openAt: pastIso(3),
        closeAt: futureIso(30),
        maxAttempts: 5,
        shuffleQuestions: false,
        shuffleOptions: false,
        showAnswersPolicy: 'AFTER_SUBMIT' as const,
        isLockedForClass: false,
        lockedStudentIds: [],
        extraAttemptGrants: [],
        questions: [
          {
            id: 'q-web101-1-1',
            subjectCode: 'WEB101',
            topicTag: 'HTTP',
            difficulty: 'EASY' as const,
            stem: 'Mã trạng thái HTTP nào biểu thị yêu cầu thành công và tạo mới tài nguyên?',
            options: [
              { id: 'opt-1', text: '200 OK', isCorrect: false },
              { id: 'opt-2', text: '201 Created', isCorrect: true },
              { id: 'opt-3', text: '400 Bad Request', isCorrect: false },
              { id: 'opt-4', text: '404 Not Found', isCorrect: false },
            ],
            explanation:
              'HTTP 201 Created biểu thị tài nguyên mới đã được tạo thành công sau POST.',
            version: 1,
          },
          {
            id: 'q-web101-1-2',
            subjectCode: 'WEB101',
            topicTag: 'REST',
            difficulty: 'MEDIUM' as const,
            stem: 'Phương thức HTTP nào có tính idempotent khi cập nhật toàn bộ tài nguyên?',
            options: [
              { id: 'opt-1', text: 'POST', isCorrect: false },
              { id: 'opt-2', text: 'PUT', isCorrect: true },
              { id: 'opt-3', text: 'CONNECT', isCorrect: false },
              { id: 'opt-4', text: 'TRACE', isCorrect: false },
            ],
            explanation:
              'PUT thay thế toàn bộ tài nguyên và lặp lại nhiều lần cho kết quả như nhau.',
            version: 1,
          },
          {
            id: 'q-web101-1-3',
            subjectCode: 'WEB101',
            topicTag: 'Auth',
            difficulty: 'MEDIUM' as const,
            stem: 'Mã lỗi HTTP 423 Locked thường dùng cho tình huống nào?',
            options: [
              { id: 'opt-1', text: 'Sai đường dẫn', isCorrect: false },
              { id: 'opt-2', text: 'Tài khoản bị khóa tạm thời', isCorrect: true },
              { id: 'opt-3', text: 'Lỗi máy chủ 500', isCorrect: false },
              { id: 'opt-4', text: 'Chuyển hướng tạm thời', isCorrect: false },
            ],
            explanation:
              '423 Locked biểu thị tài nguyên hoặc tài khoản đang bị khóa truy cập.',
            version: 1,
          },
        ],
        createdAt: pastIso(3),
        updatedAt: pastIso(3),
      },
      {
        id: 'qiz-web101-2',
        classId: 'cls-web101-01',
        chapterId: 'chp-web101-2',
        title: 'Trắc nghiệm Chương 2: CSS Grid & Layout',
        description: 'Hoàn thành khi đạt > 50% số câu đúng.',
        status: QuizStatus.PUBLISHED,
        durationMin: 10,
        openAt: pastIso(2),
        closeAt: futureIso(30),
        maxAttempts: null,
        shuffleQuestions: true,
        shuffleOptions: true,
        showAnswersPolicy: 'AFTER_SUBMIT' as const,
        isLockedForClass: false,
        lockedStudentIds: [],
        extraAttemptGrants: [],
        questions: [
          {
            id: 'q-web101-2-1',
            subjectCode: 'WEB101',
            topicTag: 'CSS',
            difficulty: 'EASY' as const,
            stem: 'Thuộc tính CSS nào kích hoạt bố cục lưới hai chiều?',
            options: [
              { id: 'opt-1', text: 'display: block', isCorrect: false },
              { id: 'opt-2', text: 'display: grid', isCorrect: true },
              { id: 'opt-3', text: 'position: sticky', isCorrect: false },
              { id: 'opt-4', text: 'float: left', isCorrect: false },
            ],
            explanation: 'display: grid kích hoạt CSS Grid Layout.',
            version: 1,
          },
          {
            id: 'q-web101-2-2',
            subjectCode: 'WEB101',
            topicTag: 'CSS',
            difficulty: 'MEDIUM' as const,
            stem: 'Đơn vị nào chia tỷ lệ phần không gian còn lại trong CSS Grid?',
            options: [
              { id: 'opt-1', text: 'fr', isCorrect: true },
              { id: 'opt-2', text: 'px', isCorrect: false },
              { id: 'opt-3', text: 'pt', isCorrect: false },
              { id: 'opt-4', text: 'deg', isCorrect: false },
            ],
            explanation: 'Đơn vị fr (fraction) đại diện cho một phần không gian trống.',
            version: 1,
          },
        ],
        createdAt: pastIso(2),
        updatedAt: pastIso(2),
      },
      {
        id: 'qiz-db201-1',
        classId: 'cls-db201-ready',
        chapterId: 'chp-db201-1',
        title: 'Trắc nghiệm Chương 1: Indexing & Ràng buộc dữ liệu',
        description: 'Bài kiểm tra trắc nghiệm bắt buộc lớp DB2601 (đạt > 50%).',
        status: QuizStatus.PUBLISHED,
        durationMin: 20,
        openAt: pastIso(5),
        closeAt: futureIso(15),
        maxAttempts: 3,
        shuffleQuestions: false,
        shuffleOptions: false,
        showAnswersPolicy: 'AFTER_SUBMIT' as const,
        isLockedForClass: false,
        lockedStudentIds: [],
        extraAttemptGrants: [],
        questions: [
          {
            id: 'q-db201-1-1',
            subjectCode: 'DB201',
            topicTag: 'Index',
            difficulty: 'EASY' as const,
            stem: 'Loại index nào cho phép nhiều document có giá trị null nhưng vẫn duy nhất khi có giá trị?',
            options: [
              { id: 'opt-1', text: 'Sparse unique index', isCorrect: true },
              { id: 'opt-2', text: 'Text index', isCorrect: false },
              { id: 'opt-3', text: 'TTL index', isCorrect: false },
              { id: 'opt-4', text: 'Hashed index', isCorrect: false },
            ],
            explanation: 'Sparse unique index bỏ qua các document thiếu trường chỉ mục.',
            version: 1,
          },
          {
            id: 'q-db201-1-2',
            subjectCode: 'DB201',
            topicTag: 'Query',
            difficulty: 'MEDIUM' as const,
            stem: 'Lệnh nào kiểm tra kế hoạch thực thi truy vấn trong MongoDB?',
            options: [
              { id: 'opt-1', text: 'explain()', isCorrect: true },
              { id: 'opt-2', text: 'describe()', isCorrect: false },
              { id: 'opt-3', text: 'inspect()', isCorrect: false },
              { id: 'opt-4', text: 'trace()', isCorrect: false },
            ],
            explanation: 'explain() trả về executionStats và winningPlan.',
            version: 1,
          },
        ],
        createdAt: pastIso(5),
        updatedAt: pastIso(5),
      },
    ];

    for (const quiz of quizzes) {
      await this.persistence.quizzes.create(quiz);
    }

    const quizAttempts = [
      {
        id: 'att-db201-minh-1',
        quizId: 'qiz-db201-1',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-01',
        attemptNo: 1,
        status: AttemptStatus.DA_NOP,
        startedAt: pastIso(3),
        serverEndsAt: pastIso(3),
        submittedAt: pastIso(3),
        submitReason: 'MANUAL' as const,
        answers: [
          { questionId: 'q-db201-1-1', optionId: 'opt-1', savedAt: pastIso(3) },
          { questionId: 'q-db201-1-2', optionId: 'opt-1', savedAt: pastIso(3) },
        ],
        score: 9.0,
        updatedAt: pastIso(3),
      },
      {
        id: 'att-db201-lan-1',
        quizId: 'qiz-db201-1',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-02',
        attemptNo: 1,
        status: AttemptStatus.DA_NOP,
        startedAt: pastIso(3),
        serverEndsAt: pastIso(3),
        submittedAt: pastIso(3),
        submitReason: 'MANUAL' as const,
        answers: [
          { questionId: 'q-db201-1-1', optionId: 'opt-1', savedAt: pastIso(3) },
          { questionId: 'q-db201-1-2', optionId: 'opt-2', savedAt: pastIso(3) },
        ],
        score: 7.5,
        updatedAt: pastIso(3),
      },
    ];

    for (const attempt of quizAttempts) {
      await this.persistence.quizAttempts.create(attempt);
    }

    const assignments = [
      {
        id: 'asg-web101-1',
        classId: 'cls-web101-01',
        chapterId: 'chp-web101-1',
        title: 'Bài tập 1: Phân tích gói tin HTTP Request/Response',
        description:
          'Nộp báo cáo PDF hoặc DOCX phân tích 3 request thực tế bằng DevTools.',
        attachments: [],
        openAt: pastIso(2),
        deadline: futureIso(14),
        createdAt: pastIso(2),
        updatedAt: pastIso(2),
      },
      {
        id: 'asg-web101-2',
        classId: 'cls-web101-01',
        chapterId: 'chp-web101-1',
        title: 'Bài tập 2: Thiết kế API Contract',
        description:
          'Nộp tài liệu thiết kế API RESTful. Sinh viên Minh đã công bố điểm và chỉnh sửa 2 lần.',
        attachments: [],
        openAt: pastIso(5),
        deadline: futureIso(7),
        createdAt: pastIso(5),
        updatedAt: pastIso(1),
      },
      {
        id: 'asg-db201-1',
        classId: 'cls-db201-ready',
        chapterId: 'chp-db201-1',
        title: 'Bài tập cuối kỳ DB201: Tối ưu Indexing MongoDB',
        description:
          'Bài tập đánh giá tổng kết phục vụ chốt điểm và đóng lớp DB201.',
        attachments: [],
        openAt: pastIso(6),
        deadline: pastIso(1),
        createdAt: pastIso(6),
        updatedAt: pastIso(1),
      },
    ];

    for (const assignment of assignments) {
      await this.persistence.assignments.create(assignment);
    }

    const submissions = [
      {
        id: 'sub-web101-minh-2',
        assignmentId: 'asg-web101-2',
        classId: 'cls-web101-01',
        studentId: 'usr-student-01',
        fileUrl: '/uploads/submissions/sv-minh-api-contract.pdf',
        fileName: 'sv-minh-api-contract.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 128400,
        submittedAt: pastIso(3),
        status: SubmissionStatus.DA_CO_DIEM,
        score: 8.5,
        isAbsent: false,
        comment: 'Phân tích endpoint rõ ràng, đúng chuẩn HTTP status.',
        isPublished: true,
        publishedEditCount: 2,
        gradeHistory: [
          {
            oldScore: 8.0,
            newScore: 8.25,
            oldAbsent: false,
            newAbsent: false,
            reason: 'Bổ sung điểm phần mô tả schema',
            editedBy: 'usr-lecturer-01',
            editedAt: pastIso(2),
          },
          {
            oldScore: 8.25,
            newScore: 8.5,
            oldAbsent: false,
            newAbsent: false,
            reason: 'Cộng điểm kiểm thử edge cases',
            editedBy: 'usr-lecturer-01',
            editedAt: pastIso(1),
          },
        ],
        updatedAt: pastIso(1),
      },
      {
        id: 'sub-db201-minh-1',
        assignmentId: 'asg-db201-1',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-01',
        fileUrl: '/uploads/submissions/sv-minh-db201.pdf',
        fileName: 'sv-minh-db201.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 204800,
        submittedAt: pastIso(2),
        status: SubmissionStatus.DA_CO_DIEM,
        score: 9.0,
        isAbsent: false,
        comment: 'Thiết kế compound index chính xác.',
        isPublished: true,
        publishedEditCount: 0,
        gradeHistory: [],
        updatedAt: pastIso(1),
      },
      {
        id: 'sub-db201-lan-1',
        assignmentId: 'asg-db201-1',
        classId: 'cls-db201-ready',
        studentId: 'usr-student-02',
        fileUrl: null,
        fileName: null,
        mimeType: null,
        sizeBytes: null,
        submittedAt: null,
        status: SubmissionStatus.DA_CO_DIEM,
        score: null,
        isAbsent: true,
        comment: 'Vắng nộp bài theo quy định.',
        isPublished: true,
        publishedEditCount: 0,
        gradeHistory: [],
        updatedAt: pastIso(1),
      },
    ];

    for (const submission of submissions) {
      await this.persistence.submissions.create(submission);
    }

    const classPosts = [
      {
        id: 'pst-web2601-1',
        classId: 'cls-web101-01',
        authorId: 'usr-lecturer-01',
        authorName: 'TS. Trần Thị An',
        authorRole: UserRole.LECTURER,
        type: ClassPostType.ANNOUNCEMENT,
        title: 'Thông báo kế hoạch học tập lớp WEB2601',
        content:
          'Sinh viên hoàn thành các video bài giảng và làm bài kiểm tra trắc nghiệm cuối mỗi chương (đạt trên 50%) để được tính hoàn thành học phần.',
        deadline: null,
        isPinned: true,
        attachments: [],
        createdAt: pastIso(5),
        updatedAt: pastIso(5),
      },
      {
        id: 'pst-web2601-2',
        classId: 'cls-web101-01',
        authorId: 'usr-lecturer-01',
        authorName: 'TS. Trần Thị An',
        authorRole: UserRole.LECTURER,
        type: ClassPostType.TASK,
        title: 'Nhiệm vụ tuần 2: Thiết kế API Contract RESTful',
        content:
          'Đọc tài liệu đính kèm và chuẩn bị bản mô tả API theo nhóm để thảo luận trực tiếp trên lớp tuần tới (không nộp điểm tự luận trên hệ thống).',
        deadline: futureIso(7),
        isPinned: false,
        attachments: [
          {
            id: 'att-pst-web-1',
            title: 'Đề cương & Hướng dẫn API HTTP.pdf',
            fileName: 'chuong-1-http-rest.pdf',
            url: '/uploads/samples/chuong-1-http-rest.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 312000,
            uploadedAt: pastIso(3),
          },
        ],
        createdAt: pastIso(3),
        updatedAt: pastIso(3),
      },
      {
        id: 'pst-web2601-3',
        classId: 'cls-web101-01',
        authorId: 'usr-lecturer-01',
        authorName: 'TS. Trần Thị An',
        authorRole: UserRole.LECTURER,
        type: ClassPostType.NOTE,
        title: 'Ghi chú ôn tập trước bài trắc nghiệm Chương 1',
        content:
          'Lưu ý phân biệt mã HTTP 200, 201 và 423 cũng như tính idempotent của phương thức PUT.',
        deadline: null,
        isPinned: false,
        attachments: [],
        createdAt: pastIso(2),
        updatedAt: pastIso(2),
      },
      {
        id: 'pst-db2601-1',
        classId: 'cls-db201-ready',
        authorId: 'usr-lecturer-01',
        authorName: 'TS. Trần Thị An',
        authorRole: UserRole.LECTURER,
        type: ClassPostType.TASK,
        title: 'Nhiệm vụ thực hành: Tối ưu Indexing MongoDB',
        content:
          'Tải slide hướng dẫn bên dưới và chạy thử lệnh explain() trên tập dữ liệu mẫu trước buổi thực hành.',
        deadline: futureIso(5),
        isPinned: true,
        attachments: [
          {
            id: 'att-pst-db-1',
            title: 'Slide Chương 1 - Indexing.pdf',
            fileName: 'db201-indexing.pdf',
            url: '/uploads/samples/db201-indexing.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 420000,
            uploadedAt: pastIso(4),
          },
        ],
        createdAt: pastIso(4),
        updatedAt: pastIso(4),
      },
    ];

    for (const post of classPosts) {
      await this.persistence.classPosts.create(post);
    }

    const auditLogs = [
      {
        id: 'aud-seed-01',
        actorId: 'usr-admin-01',
        actorUsername: 'admin',
        actorRole: UserRole.ADMIN,
        action: AuditAction.USER_CREATED,
        targetType: 'user',
        targetId: 'usr-student-01',
        oldValue: null,
        newValue: {
          username: 'sv.minh',
          role: UserRole.STUDENT,
          studentCode: 'SV001',
        },
        reason: 'SEED_BASELINE',
        createdAt: pastIso(6),
      },
      {
        id: 'aud-seed-02',
        actorId: 'usr-admin-01',
        actorUsername: 'admin',
        actorRole: UserRole.ADMIN,
        action: AuditAction.USER_ROLE_CHANGED,
        targetType: 'user',
        targetId: 'usr-content-01',
        oldValue: { role: UserRole.LECTURER },
        newValue: { role: UserRole.CONTENT_MANAGER },
        reason: 'Phân công phụ trách học liệu',
        createdAt: pastIso(5),
      },
      {
        id: 'aud-seed-03',
        actorId: 'usr-lecturer-01',
        actorUsername: 'gv.an',
        actorRole: UserRole.LECTURER,
        action: AuditAction.GRADE_EDITED,
        targetType: 'submission',
        targetId: 'sub-web101-minh-2',
        oldValue: { score: 8.25, publishedEditCount: 1 },
        newValue: { score: 8.5, publishedEditCount: 2 },
        reason: 'Cộng điểm kiểm thử edge cases',
        createdAt: pastIso(1),
      },
    ];

    for (const audit of auditLogs) {
      await this.persistence.auditLogs.create(audit);
    }

    this.persistence.setSeeded(true);
    this.persistence.setRuntimeMode(this.persistence.getRuntimeMode());
    void now;
    return this.getState();
  }
}
