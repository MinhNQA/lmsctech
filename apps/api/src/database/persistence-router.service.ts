import {
  BadRequestException,
  Injectable,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type AssignmentEntity,
  AttemptStatus,
  type AuditLogEntity,
  type ClassEntity,
  type ClassPostEntity,
  type CollectionCounts,
  type CourseEntity,
  type DemoSnapshotCollections,
  type DemoSnapshotPayload,
  type EnrollmentEntity,
  type QuizAttemptEntity,
  type QuizEntity,
  RuntimeMode,
  type SubmissionEntity,
  type SystemStateDto,
  type UserEntity,
  type VideoProgressEntity,
} from '@lms/shared';
import type { Connection } from 'mongoose';
import { normalizeClassTitle } from '../common/utils/completion.util';
import { DatabaseConnectionService } from './database-connection.service';
import { MemoryRepository } from './memory.repository';
import { MongooseRepository } from './mongoose.repository';
import type { FilterPredicate, IRepository } from './repository.interface';
import { COLLECTION_NAMES, COLLECTION_SCHEMAS } from './schemas';

interface RepositoryBundle {
  users: IRepository<UserEntity>;
  courses: IRepository<CourseEntity>;
  classes: IRepository<ClassEntity>;
  enrollments: IRepository<EnrollmentEntity>;
  video_progress: IRepository<VideoProgressEntity>;
  quizzes: IRepository<QuizEntity>;
  quiz_attempts: IRepository<QuizAttemptEntity>;
  assignments: IRepository<AssignmentEntity>;
  submissions: IRepository<SubmissionEntity>;
  class_posts: IRepository<ClassPostEntity>;
  audit_logs: IRepository<AuditLogEntity>;
}

@Injectable()
export class PersistenceRouterService implements OnModuleInit {
  private readonly memoryRepos: RepositoryBundle;
  private mongooseRepos: RepositoryBundle | null = null;
  private mongooseConnRef: Connection | null = null;

  private dbEnabled = false;
  private runtimeMode: RuntimeMode = RuntimeMode.LOCALSTORAGE_HYBRID;
  private stateVersion = 1;
  private seeded = false;
  private lastUpdatedAt = new Date().toISOString();

  constructor(private readonly connectionService: DatabaseConnectionService) {
    this.memoryRepos = this.createMemoryBundle();
  }

  onModuleInit(): void {
    if (this.connectionService.isConnected()) {
      const conn = this.connectionService.getConnection();
      if (conn) {
        this.ensureMongooseBundle(conn);
        this.dbEnabled = true;
        this.runtimeMode = RuntimeMode.DB_FULL;
      }
    } else {
      this.dbEnabled = false;
      this.runtimeMode = RuntimeMode.LOCALSTORAGE_HYBRID;
    }
  }

  private createMemoryBundle(): RepositoryBundle {
    return {
      users: new MemoryRepository<UserEntity>([
        {
          name: 'users_username',
          fields: ['username'],
          caseInsensitive: true,
          message: 'Tên đăng nhập đã tồn tại.',
        },
        {
          name: 'users_email',
          fields: ['email'],
          caseInsensitive: true,
          message: 'Email đã được sử dụng.',
        },
        {
          name: 'users_student_code',
          fields: ['studentCode'],
          caseInsensitive: true,
          sparse: true,
          message: 'Mã sinh viên đã tồn tại.',
        },
      ]),
      courses: new MemoryRepository<CourseEntity>([
        {
          name: 'courses_code',
          fields: ['code'],
          caseInsensitive: true,
          message: 'Mã khóa học đã tồn tại.',
        },
      ]),
      classes: new MemoryRepository<ClassEntity>([
        {
          name: 'classes_code',
          fields: ['code'],
          caseInsensitive: true,
          message: 'Mã lớp học đã tồn tại.',
        },
      ]),
      enrollments: new MemoryRepository<EnrollmentEntity>([
        {
          name: 'enrollments_class_student',
          fields: ['classId', 'studentId'],
          sparse: false,
          message: 'Sinh viên đã ghi danh vào lớp học này.',
        },
      ]),
      video_progress: new MemoryRepository<VideoProgressEntity>([
        {
          name: 'video_progress_unique',
          fields: ['studentId', 'classId', 'videoId'],
          sparse: false,
          message: 'Tiến độ video đã tồn tại.',
        },
      ]),
      quizzes: new MemoryRepository<QuizEntity>(),
      quiz_attempts: new MemoryRepository<QuizAttemptEntity>([
        {
          name: 'quiz_attempts_active_unique',
          fields: ['quizId', 'studentId'],
          where: (attempt) => attempt.status === AttemptStatus.DANG_LAM,
          sparse: false,
          message: 'Sinh viên đang có một lượt làm bài chưa nộp.',
        },
        {
          name: 'quiz_attempts_attempt_no_unique',
          fields: ['quizId', 'studentId', 'attemptNo'],
          sparse: false,
          message: 'Số lượt làm bài bị trùng.',
        },
      ]),
      assignments: new MemoryRepository<AssignmentEntity>(),
      submissions: new MemoryRepository<SubmissionEntity>([
        {
          name: 'submissions_assignment_student',
          fields: ['assignmentId', 'studentId'],
          sparse: false,
          message: 'Sinh viên đã có bản ghi nộp bài cho bài tập này.',
        },
      ]),
      class_posts: new MemoryRepository<ClassPostEntity>(),
      audit_logs: new MemoryRepository<AuditLogEntity>(),
    };
  }

  private ensureMongooseBundle(conn: Connection): RepositoryBundle {
    if (this.mongooseRepos && this.mongooseConnRef === conn) {
      return this.mongooseRepos;
    }

    this.mongooseConnRef = conn;
    this.mongooseRepos = {
      users: new MongooseRepository<UserEntity>(
        conn,
        'User',
        COLLECTION_SCHEMAS.users,
        COLLECTION_NAMES.users,
      ),
      courses: new MongooseRepository<CourseEntity>(
        conn,
        'Course',
        COLLECTION_SCHEMAS.courses,
        COLLECTION_NAMES.courses,
      ),
      classes: new MongooseRepository<ClassEntity>(
        conn,
        'Class',
        COLLECTION_SCHEMAS.classes,
        COLLECTION_NAMES.classes,
      ),
      enrollments: new MongooseRepository<EnrollmentEntity>(
        conn,
        'Enrollment',
        COLLECTION_SCHEMAS.enrollments,
        COLLECTION_NAMES.enrollments,
      ),
      video_progress: new MongooseRepository<VideoProgressEntity>(
        conn,
        'VideoProgress',
        COLLECTION_SCHEMAS.video_progress,
        COLLECTION_NAMES.video_progress,
      ),
      quizzes: new MongooseRepository<QuizEntity>(
        conn,
        'Quiz',
        COLLECTION_SCHEMAS.quizzes,
        COLLECTION_NAMES.quizzes,
      ),
      quiz_attempts: new MongooseRepository<QuizAttemptEntity>(
        conn,
        'QuizAttempt',
        COLLECTION_SCHEMAS.quiz_attempts,
        COLLECTION_NAMES.quiz_attempts,
      ),
      assignments: new MongooseRepository<AssignmentEntity>(
        conn,
        'Assignment',
        COLLECTION_SCHEMAS.assignments,
        COLLECTION_NAMES.assignments,
      ),
      submissions: new MongooseRepository<SubmissionEntity>(
        conn,
        'Submission',
        COLLECTION_SCHEMAS.submissions,
        COLLECTION_NAMES.submissions,
      ),
      class_posts: new MongooseRepository<ClassPostEntity>(
        conn,
        'ClassPost',
        COLLECTION_SCHEMAS.class_posts,
        COLLECTION_NAMES.class_posts,
      ),
      audit_logs: new MongooseRepository<AuditLogEntity>(
        conn,
        'AuditLog',
        COLLECTION_SCHEMAS.audit_logs,
        COLLECTION_NAMES.audit_logs,
      ),
    };

    return this.mongooseRepos;
  }

  private resolveTargetRepo<K extends keyof RepositoryBundle>(
    key: K,
  ): RepositoryBundle[K] {
    if (this.dbEnabled) {
      const conn = this.connectionService.getConnection();
      if (conn) {
        return this.ensureMongooseBundle(conn)[key];
      }
    }
    return this.memoryRepos[key];
  }

  private wrapRepository<K extends keyof RepositoryBundle, T extends { id: string }>(
    key: K,
  ): IRepository<T> {
    const getRepo = (): IRepository<T> =>
      this.resolveTargetRepo(key) as unknown as IRepository<T>;

    return {
      findAll: () => getRepo().findAll(),
      findById: (id: string) => getRepo().findById(id),
      findOne: (filter: FilterPredicate<T>) => getRepo().findOne(filter),
      findMany: (filter: FilterPredicate<T>) => getRepo().findMany(filter),
      create: async (entity: T) => {
        const created = await getRepo().create(entity);
        this.bumpVersion();
        return created;
      },
      updateById: async (id: string, patch: Partial<T>) => {
        const updated = await getRepo().updateById(id, patch);
        if (updated) {
          this.bumpVersion();
        }
        return updated;
      },
      deleteById: async (id: string) => {
        const deleted = await getRepo().deleteById(id);
        if (deleted) {
          this.bumpVersion();
        }
        return deleted;
      },
      replaceAll: async (items: T[]) => {
        await getRepo().replaceAll(items);
        this.bumpVersion();
      },
      count: (filter?: FilterPredicate<T>) => getRepo().count(filter),
      clear: async () => {
        await getRepo().clear();
        this.bumpVersion();
      },
    };
  }

  get users(): IRepository<UserEntity> {
    return this.wrapRepository<'users', UserEntity>('users');
  }

  get courses(): IRepository<CourseEntity> {
    return this.wrapRepository<'courses', CourseEntity>('courses');
  }

  get classes(): IRepository<ClassEntity> {
    return this.wrapRepository<'classes', ClassEntity>('classes');
  }

  get enrollments(): IRepository<EnrollmentEntity> {
    return this.wrapRepository<'enrollments', EnrollmentEntity>('enrollments');
  }

  get videoProgress(): IRepository<VideoProgressEntity> {
    return this.wrapRepository<'video_progress', VideoProgressEntity>(
      'video_progress',
    );
  }

  get quizzes(): IRepository<QuizEntity> {
    return this.wrapRepository<'quizzes', QuizEntity>('quizzes');
  }

  get quizAttempts(): IRepository<QuizAttemptEntity> {
    return this.wrapRepository<'quiz_attempts', QuizAttemptEntity>(
      'quiz_attempts',
    );
  }

  get assignments(): IRepository<AssignmentEntity> {
    return this.wrapRepository<'assignments', AssignmentEntity>('assignments');
  }

  get submissions(): IRepository<SubmissionEntity> {
    return this.wrapRepository<'submissions', SubmissionEntity>('submissions');
  }

  get classPosts(): IRepository<ClassPostEntity> {
    return this.wrapRepository<'class_posts', ClassPostEntity>('class_posts');
  }

  get auditLogs(): IRepository<AuditLogEntity> {
    return this.wrapRepository<'audit_logs', AuditLogEntity>('audit_logs');
  }

  private bumpVersion(): void {
    this.stateVersion += 1;
    this.lastUpdatedAt = new Date().toISOString();
  }

  isDbEnabled(): boolean {
    return this.dbEnabled;
  }

  isDbConnected(): boolean {
    return this.connectionService.isConnected();
  }

  getRuntimeMode(): RuntimeMode {
    return this.runtimeMode;
  }

  getStateVersion(): number {
    return this.stateVersion;
  }

  isSeeded(): boolean {
    return this.seeded;
  }

  setSeeded(value: boolean): void {
    this.seeded = value;
  }

  getLastUpdatedAt(): string {
    return this.lastUpdatedAt;
  }

  async setDbEnabled(enabled: boolean, mongoUri?: string): Promise<void> {
    if (enabled) {
      try {
        const conn = await this.connectionService.connect(mongoUri);
        this.ensureMongooseBundle(conn);
        this.dbEnabled = true;
        this.runtimeMode = RuntimeMode.DB_FULL;
        this.bumpVersion();
      } catch {
        this.dbEnabled = false;
        this.runtimeMode = RuntimeMode.LOCALSTORAGE_HYBRID;
        this.mongooseRepos = null;
        this.mongooseConnRef = null;
        throw new ServiceUnavailableException({
          code: 'DB_UNAVAILABLE',
          message:
            'Không thể kết nối MongoDB. Hệ thống giữ chế độ DB: OFF (localStorage hybrid).',
        });
      }
      return;
    }

    await this.connectionService.disconnect();
    this.mongooseRepos = null;
    this.mongooseConnRef = null;
    this.dbEnabled = false;
    this.runtimeMode = RuntimeMode.LOCALSTORAGE_HYBRID;
    this.bumpVersion();
  }

  setRuntimeMode(mode: RuntimeMode): void {
    if (mode === RuntimeMode.DB_FULL && !this.dbEnabled) {
      throw new BadRequestException({
        code: 'DB_REQUIRED_FOR_FULL_MODE',
        message: 'Cần bật DB: ON trước khi chuyển sang chế độ backend+frontend+db.',
      });
    }
    this.runtimeMode = mode;
    this.bumpVersion();
  }

  async exportSnapshot(): Promise<DemoSnapshotPayload> {
    const [
      users,
      courses,
      classes,
      enrollments,
      video_progress,
      quizzes,
      quiz_attempts,
      assignments,
      submissions,
      class_posts,
      audit_logs,
    ] = await Promise.all([
      this.resolveTargetRepo('users').findAll(),
      this.resolveTargetRepo('courses').findAll(),
      this.resolveTargetRepo('classes').findAll(),
      this.resolveTargetRepo('enrollments').findAll(),
      this.resolveTargetRepo('video_progress').findAll(),
      this.resolveTargetRepo('quizzes').findAll(),
      this.resolveTargetRepo('quiz_attempts').findAll(),
      this.resolveTargetRepo('assignments').findAll(),
      this.resolveTargetRepo('submissions').findAll(),
      this.resolveTargetRepo('class_posts').findAll(),
      this.resolveTargetRepo('audit_logs').findAll(),
    ]);

    const collections: DemoSnapshotCollections = {
      users,
      courses,
      classes,
      enrollments,
      video_progress,
      quizzes,
      quiz_attempts,
      assignments,
      submissions,
      class_posts,
      audit_logs,
    };

    return {
      stateVersion: this.stateVersion,
      exportedAt: new Date().toISOString(),
      collections,
    };
  }

  async importSnapshot(payload: DemoSnapshotPayload): Promise<void> {
    const c = payload.collections;
    const normalizedClasses = (c.classes ?? []).map((cls) => ({
      ...cls,
      name: normalizeClassTitle(cls.name),
    }));
    await Promise.all([
      this.resolveTargetRepo('users').replaceAll(c.users ?? []),
      this.resolveTargetRepo('courses').replaceAll(c.courses ?? []),
      this.resolveTargetRepo('classes').replaceAll(normalizedClasses),
      this.resolveTargetRepo('enrollments').replaceAll(c.enrollments ?? []),
      this.resolveTargetRepo('video_progress').replaceAll(
        c.video_progress ?? [],
      ),
      this.resolveTargetRepo('quizzes').replaceAll(c.quizzes ?? []),
      this.resolveTargetRepo('quiz_attempts').replaceAll(c.quiz_attempts ?? []),
      this.resolveTargetRepo('assignments').replaceAll(c.assignments ?? []),
      this.resolveTargetRepo('submissions').replaceAll(c.submissions ?? []),
      this.resolveTargetRepo('class_posts').replaceAll(c.class_posts ?? []),
      this.resolveTargetRepo('audit_logs').replaceAll(c.audit_logs ?? []),
    ]);

    this.seeded =
      (c.users?.length ?? 0) > 0 ||
      (c.courses?.length ?? 0) > 0 ||
      (c.classes?.length ?? 0) > 0;
    this.stateVersion = Math.max(this.stateVersion, payload.stateVersion ?? 0) + 1;
    this.lastUpdatedAt = new Date().toISOString();
  }

  async resetAllData(): Promise<void> {
    await Promise.all([
      this.resolveTargetRepo('users').clear(),
      this.resolveTargetRepo('courses').clear(),
      this.resolveTargetRepo('classes').clear(),
      this.resolveTargetRepo('enrollments').clear(),
      this.resolveTargetRepo('video_progress').clear(),
      this.resolveTargetRepo('quizzes').clear(),
      this.resolveTargetRepo('quiz_attempts').clear(),
      this.resolveTargetRepo('assignments').clear(),
      this.resolveTargetRepo('submissions').clear(),
      this.resolveTargetRepo('class_posts').clear(),
      this.resolveTargetRepo('audit_logs').clear(),
    ]);
    this.seeded = false;
    this.bumpVersion();
  }

  async getCollectionCounts(): Promise<CollectionCounts> {
    const [
      users,
      courses,
      classes,
      enrollments,
      video_progress,
      quizzes,
      quiz_attempts,
      assignments,
      submissions,
      class_posts,
      audit_logs,
    ] = await Promise.all([
      this.resolveTargetRepo('users').count(),
      this.resolveTargetRepo('courses').count(),
      this.resolveTargetRepo('classes').count(),
      this.resolveTargetRepo('enrollments').count(),
      this.resolveTargetRepo('video_progress').count(),
      this.resolveTargetRepo('quizzes').count(),
      this.resolveTargetRepo('quiz_attempts').count(),
      this.resolveTargetRepo('assignments').count(),
      this.resolveTargetRepo('submissions').count(),
      this.resolveTargetRepo('class_posts').count(),
      this.resolveTargetRepo('audit_logs').count(),
    ]);

    return {
      users,
      courses,
      classes,
      enrollments,
      video_progress,
      quizzes,
      quiz_attempts,
      assignments,
      submissions,
      class_posts,
      audit_logs,
    };
  }

  async getSystemState(demoControlEnabled: boolean): Promise<SystemStateDto> {
    const counts = await this.getCollectionCounts();
    return {
      dbEnabled: this.dbEnabled,
      dbConnected: this.isDbConnected(),
      runtimeMode: this.runtimeMode,
      stateVersion: this.stateVersion,
      seeded:
        this.seeded ||
        counts.users > 0 ||
        counts.courses > 0 ||
        counts.classes > 0,
      demoControlEnabled,
      counts,
      lastUpdatedAt: this.lastUpdatedAt,
    };
  }
}
