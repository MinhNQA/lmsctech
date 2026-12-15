import {
  AddLessonMaterialRequestDto,
  AddLessonVideoRequestDto,
  AssignmentEntity,
  AssignmentGradingBoardDto,
  AssignmentListItemDto,
  AuditLogsListResponseDto,
  AuditLogsQueryDto,
  AuthSessionResponse,
  BulkImportUsersRequestDto,
  BulkImportUsersResultDto,
  ChangePasswordRequestDto,
  ChapterProgressSummaryDto,
  ClassClosurePreviewDto,
  ClassEnrollmentItemDto,
  ClassLearningViewDto,
  ClassMaterialQuotaDto,
  ClassMonitorResponseDto,
  ClassPostEntity,
  ClassPostType,
  ClassStatus,
  ClassWithDetailsDto,
  CourseEntity,
  CourseStatus,
  CreateAssignmentRequestDto,
  CreateChapterRequestDto,
  CreateClassPostRequestDto,
  CreateClassRequestDto,
  CreateCourseRequestDto,
  CreateLessonRequestDto,
  CreateQuizRequestDto,
  CreateUserRequestDto,
  DemoSnapshotPayload,
  DuplicateQuizRequestDto,
  EnrollImportRequestDto,
  EnrollImportResultDto,
  EnrollStudentRequestDto,
  GradeSubmissionRequestDto,
  GrantExtraAttemptRequestDto,
  ImportQuizQuestionsRequestDto,
  ImportQuizQuestionsResultDto,
  LecturerOptionDto,
  LoginRequestDto,
  PublicUser,
  PublishGradesRequestDto,
  QuizAttemptResultDetailDto,
  QuizAttemptRuntimeDto,
  QuizEntity,
  QuizListItemDto,
  RefreshTokenRequestDto,
  ReorderIdsRequestDto,
  ResetUserPasswordRequestDto,
  RuntimeMode,
  SaveQuizAnswersRequestDto,
  SaveQuizAnswersResponseDto,
  StudentClassProgressRowDto,
  StudentCourseProgressSummaryDto,
  StudentDashboardResponseDto,
  StudentQuizResultsSummaryDto,
  SubmissionEntity,
  SubmitQuizRequestDto,
  SystemStateDto,
  UpdateAssignmentRequestDto,
  UpdateChapterRequestDto,
  UpdateClassPostRequestDto,
  UpdateClassRequestDto,
  UpdateCourseRequestDto,
  UpdateLessonRequestDto,
  UpdateProfileRequestDto,
  UpdateQuizLockRequestDto,
  UpdateQuizRequestDto,
  UpdateSystemConfigDto,
  UpdateUserRequestDto,
  UpdateVideoProgressRequestDto,
  UpdateVideoProgressResponseDto,
  UsersListQueryDto,
  UsersListResponseDto,
} from '@lms/shared';

export class ClientApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly timestamp?: string;
  public readonly path?: string;
  public readonly isNetworkError: boolean;

  constructor(params: {
    message: string;
    statusCode?: number;
    code?: string;
    details?: unknown;
    timestamp?: string;
    path?: string;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = 'ClientApiError';
    this.statusCode = params.statusCode ?? 0;
    this.code = params.code ?? 'UNKNOWN_ERROR';
    this.details = params.details;
    this.timestamp = params.timestamp;
    this.path = params.path;
    this.isNetworkError = Boolean(params.isNetworkError);
  }
}

export interface SystemProviderNamespace {
  getState(): Promise<SystemStateDto>;
  updateConfig(dto: UpdateSystemConfigDto): Promise<SystemStateDto>;
  seedDemo(): Promise<SystemStateDto>;
  resetDemo(): Promise<SystemStateDto>;
  getSnapshot(): Promise<DemoSnapshotPayload>;
  syncSnapshot(payload: DemoSnapshotPayload): Promise<SystemStateDto>;
}

export interface AuthProviderNamespace {
  login(dto: LoginRequestDto): Promise<AuthSessionResponse>;
  logout(refreshToken?: string): Promise<void>;
  refresh(dto: RefreshTokenRequestDto): Promise<AuthSessionResponse>;
  me(): Promise<PublicUser>;
  updateProfile(dto: UpdateProfileRequestDto): Promise<PublicUser>;
  changePassword(dto: ChangePasswordRequestDto): Promise<void>;
}

export interface UsersProviderNamespace {
  list(query?: UsersListQueryDto): Promise<UsersListResponseDto>;
  create(dto: CreateUserRequestDto): Promise<PublicUser>;
  update(id: string, dto: UpdateUserRequestDto): Promise<PublicUser>;
  resetPassword(id: string, dto: ResetUserPasswordRequestDto): Promise<void>;
  bulkImport(dto: BulkImportUsersRequestDto): Promise<BulkImportUsersResultDto>;
}

export interface CoursesListQuery {
  search?: string;
  status?: CourseStatus;
}

export interface CoursesProviderNamespace {
  list(query?: CoursesListQuery): Promise<CourseEntity[]>;
  getById(id: string): Promise<CourseEntity>;
  create(dto: CreateCourseRequestDto): Promise<CourseEntity>;
  update(id: string, dto: UpdateCourseRequestDto): Promise<CourseEntity>;
  remove(id: string): Promise<void>;
  createChapter(courseId: string, dto: CreateChapterRequestDto): Promise<CourseEntity>;
  updateChapter(
    courseId: string,
    chapterId: string,
    dto: UpdateChapterRequestDto,
  ): Promise<CourseEntity>;
  removeChapter(
    courseId: string,
    chapterId: string,
    confirm?: boolean,
  ): Promise<CourseEntity>;
  reorderChapters(
    courseId: string,
    dto: ReorderIdsRequestDto,
  ): Promise<CourseEntity>;
  createLesson(
    courseId: string,
    chapterId: string,
    dto: CreateLessonRequestDto,
  ): Promise<CourseEntity>;
  updateLesson(
    courseId: string,
    chapterId: string,
    lessonId: string,
    dto: UpdateLessonRequestDto,
  ): Promise<CourseEntity>;
  removeLesson(
    courseId: string,
    chapterId: string,
    lessonId: string,
    confirm?: boolean,
  ): Promise<CourseEntity>;
  reorderLessons(
    courseId: string,
    chapterId: string,
    dto: ReorderIdsRequestDto,
  ): Promise<CourseEntity>;
  addLessonVideo(
    courseId: string,
    lessonId: string,
    dto: AddLessonVideoRequestDto,
  ): Promise<CourseEntity>;
  addLessonMaterial(
    courseId: string,
    lessonId: string,
    dto: AddLessonMaterialRequestDto,
  ): Promise<CourseEntity>;
  uploadLessonMaterial(
    courseId: string,
    lessonId: string,
    file: File,
    title?: string,
  ): Promise<CourseEntity>;
  removeLessonMedia(
    courseId: string,
    lessonId: string,
    mediaId: string,
    type: 'video' | 'material',
    confirm?: boolean,
  ): Promise<CourseEntity>;
  downloadMaterial(
    courseId: string,
    materialId: string,
    fallbackUrl?: string,
    filename?: string,
  ): Promise<{ url?: string; downloadCount?: number }>;
}

export interface ClassesListQuery {
  search?: string;
  status?: ClassStatus;
  year?: number;
  courseId?: string;
  termCode?: string;
  scope?: 'all' | 'enrolled' | 'teaching';
}

export interface ClassesProviderNamespace {
  lookupLecturers(): Promise<LecturerOptionDto[]>;
  listYears(): Promise<number[]>;
  list(query?: ClassesListQuery): Promise<ClassWithDetailsDto[]>;
  getById(id: string): Promise<ClassWithDetailsDto>;
  create(dto: CreateClassRequestDto): Promise<ClassWithDetailsDto>;
  update(id: string, dto: UpdateClassRequestDto): Promise<ClassWithDetailsDto>;
  remove(id: string): Promise<void>;
  listEnrollments(classId: string): Promise<ClassEnrollmentItemDto[]>;
  enrollStudent(
    classId: string,
    dto: EnrollStudentRequestDto,
  ): Promise<ClassEnrollmentItemDto>;
  removeEnrollment(classId: string, studentId: string): Promise<void>;
  importEnrollments(
    classId: string,
    dto: EnrollImportRequestDto,
  ): Promise<EnrollImportResultDto>;
  listMaterials(classId: string): Promise<ClassMaterialQuotaDto>;
  uploadMaterial(
    classId: string,
    file: File,
    options?: { title?: string; chapterId?: string },
  ): Promise<ClassMaterialQuotaDto>;
  removeMaterial(
    classId: string,
    materialId: string,
  ): Promise<ClassMaterialQuotaDto>;
}

export interface ProgressProviderNamespace {
  updateVideoProgress(
    videoId: string,
    dto: UpdateVideoProgressRequestDto,
  ): Promise<UpdateVideoProgressResponseDto>;
  getMyProgress(): Promise<StudentCourseProgressSummaryDto[]>;
  getClassLearningView(classId: string): Promise<ClassLearningViewDto>;
  getClassStudentProgress(classId: string): Promise<StudentClassProgressRowDto[]>;
  getChapterSummary?(
    classId: string,
    chapterId: string,
  ): Promise<ChapterProgressSummaryDto>;
}

export interface QuizzesListQuery {
  classId?: string;
  chapterId?: string;
}

export interface QuizzesProviderNamespace {
  list(query?: QuizzesListQuery): Promise<QuizListItemDto[]>;
  getById(id: string): Promise<QuizEntity>;
  create(dto: CreateQuizRequestDto): Promise<QuizEntity>;
  update(id: string, dto: UpdateQuizRequestDto): Promise<QuizEntity>;
  remove(id: string): Promise<void>;
  importQuestions(
    dto: ImportQuizQuestionsRequestDto,
  ): Promise<ImportQuizQuestionsResultDto>;
  publish(id: string): Promise<QuizEntity>;
  duplicate(id: string, dto: DuplicateQuizRequestDto): Promise<QuizEntity>;
  grantExtraAttempt(
    id: string,
    dto: GrantExtraAttemptRequestDto,
  ): Promise<QuizEntity>;
  updateLock(
    id: string,
    dto: UpdateQuizLockRequestDto,
  ): Promise<QuizListItemDto>;
  startAttempt(id: string): Promise<QuizAttemptRuntimeDto>;
  getResults(id: string): Promise<StudentQuizResultsSummaryDto>;
  resumeAttempt(attemptId: string): Promise<QuizAttemptRuntimeDto>;
  saveAnswers(
    attemptId: string,
    dto: SaveQuizAnswersRequestDto,
  ): Promise<SaveQuizAnswersResponseDto>;
  submitAttempt(
    attemptId: string,
    dto?: SubmitQuizRequestDto,
  ): Promise<QuizAttemptResultDetailDto>;
  getAttemptResult(attemptId: string): Promise<QuizAttemptResultDetailDto>;
}

export interface AssignmentsListQuery {
  classId?: string;
  chapterId?: string;
}

export interface AssignmentsProviderNamespace {
  list(query?: AssignmentsListQuery): Promise<AssignmentListItemDto[]>;
  getById(id: string): Promise<AssignmentListItemDto>;
  create(dto: CreateAssignmentRequestDto): Promise<AssignmentEntity>;
  update(id: string, dto: UpdateAssignmentRequestDto): Promise<AssignmentEntity>;
  remove(id: string): Promise<void>;
  submit(
    assignmentId: string,
    file: File,
    idempotencyKey?: string,
  ): Promise<SubmissionEntity>;
  listSubmissions(assignmentId: string): Promise<AssignmentGradingBoardDto>;
  gradeByStudent(
    assignmentId: string,
    studentId: string,
    dto: GradeSubmissionRequestDto,
  ): Promise<SubmissionEntity>;
  gradeSubmission(
    submissionId: string,
    dto: GradeSubmissionRequestDto,
  ): Promise<SubmissionEntity>;
  publishGrades(
    assignmentId: string,
    dto?: PublishGradesRequestDto,
  ): Promise<AssignmentGradingBoardDto | SubmissionEntity[] | { publishedCount?: number }>;
  downloadSubmissionFile(
    submissionId: string,
    fileUrl?: string | null,
    filename?: string | null,
  ): Promise<void>;
}

export interface AnalyticsProviderNamespace {
  getStudentDashboard(): Promise<StudentDashboardResponseDto>;
  getClassMonitor(classId: string): Promise<ClassMonitorResponseDto>;
  getClosurePreview(classId: string): Promise<ClassClosurePreviewDto>;
  closeClass(classId: string): Promise<ClassWithDetailsDto>;
  exportGradesExcel(classId: string, fallbackFilename?: string): Promise<void>;
}

export interface ClassPostsProviderNamespace {
  list(classId: string, type?: ClassPostType): Promise<ClassPostEntity[]>;
  create(
    classId: string,
    dto: CreateClassPostRequestDto,
    files?: File[],
  ): Promise<ClassPostEntity>;
  update(
    classId: string,
    postId: string,
    dto: UpdateClassPostRequestDto,
  ): Promise<ClassPostEntity>;
  remove(classId: string, postId: string): Promise<void>;
}

export interface AuditLogsProviderNamespace {
  list(query?: AuditLogsQueryDto): Promise<AuditLogsListResponseDto>;
}

export interface IDataProvider {
  readonly mode: RuntimeMode;
  readonly system: SystemProviderNamespace;
  readonly auth: AuthProviderNamespace;
  readonly users: UsersProviderNamespace;
  readonly courses: CoursesProviderNamespace;
  readonly classes: ClassesProviderNamespace;
  readonly progress: ProgressProviderNamespace;
  readonly quizzes: QuizzesProviderNamespace;
  readonly assignments: AssignmentsProviderNamespace;
  readonly classPosts: ClassPostsProviderNamespace;
  readonly analytics: AnalyticsProviderNamespace;
  readonly auditLogs: AuditLogsProviderNamespace;
}
