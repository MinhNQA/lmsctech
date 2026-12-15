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
  ClassClosurePreviewDto,
  ClassEnrollmentItemDto,
  ClassLearningViewDto,
  ClassMaterialQuotaDto,
  ClassMonitorResponseDto,
  ClassPostEntity,
  ClassPostType,
  ClassWithDetailsDto,
  CourseEntity,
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
import { getApiBaseUrl, HttpClient, sharedHttpClient } from './http-client';
import {
  AnalyticsProviderNamespace,
  AssignmentsListQuery,
  AssignmentsProviderNamespace,
  AuditLogsProviderNamespace,
  AuthProviderNamespace,
  ClassesListQuery,
  ClassesProviderNamespace,
  ClassPostsProviderNamespace,
  CoursesListQuery,
  CoursesProviderNamespace,
  IDataProvider,
  ProgressProviderNamespace,
  QuizzesListQuery,
  QuizzesProviderNamespace,
  SystemProviderNamespace,
  UsersProviderNamespace,
} from './types';

function buildUsersListPath(query?: UsersListQueryDto): string {
  if (!query) {
    return '/users';
  }
  const params = new URLSearchParams();
  if (query.search && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.role) {
    params.set('role', query.role);
  }
  if (query.status) {
    params.set('status', query.status);
  }
  if (typeof query.page === 'number' && Number.isFinite(query.page)) {
    params.set('page', String(query.page));
  }
  if (typeof query.limit === 'number' && Number.isFinite(query.limit)) {
    params.set('limit', String(query.limit));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/users?${qs}` : '/users';
}

export function createAuthNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): AuthProviderNamespace {
  return {
    login: (dto: LoginRequestDto) =>
      http.request<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: dto,
      }),
    logout: async (refreshToken?: string) => {
      await http.request<unknown>('/auth/logout', {
        method: 'POST',
        body: refreshToken ? { refreshToken } : {},
      });
    },
    refresh: (dto: RefreshTokenRequestDto) =>
      http.request<AuthSessionResponse>('/auth/refresh', {
        method: 'POST',
        body: dto,
      }),
    me: () => http.request<PublicUser>('/users/me'),
    updateProfile: async (dto: UpdateProfileRequestDto) => {
      const updated = await http.request<PublicUser>('/users/me', {
        method: 'PATCH',
        body: dto,
      });
      if (afterMutate) {
        await afterMutate();
      }
      return updated;
    },
    changePassword: async (dto: ChangePasswordRequestDto) => {
      await http.request<unknown>('/auth/password', {
        method: 'PATCH',
        body: dto,
      });
      if (afterMutate) {
        await afterMutate();
      }
    },
  };
}

export function createUsersNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): UsersProviderNamespace {
  return {
    list: (query?: UsersListQueryDto) =>
      http.request<UsersListResponseDto>(buildUsersListPath(query)),
    create: async (dto: CreateUserRequestDto) => {
      const created = await http.request<PublicUser>('/users', {
        method: 'POST',
        body: dto,
      });
      if (afterMutate) {
        await afterMutate();
      }
      return created;
    },
    update: async (id: string, dto: UpdateUserRequestDto) => {
      const updated = await http.request<PublicUser>(
        `/users/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: dto,
        },
      );
      if (afterMutate) {
        await afterMutate();
      }
      return updated;
    },
    resetPassword: async (id: string, dto: ResetUserPasswordRequestDto) => {
      await http.request<unknown>(
        `/users/${encodeURIComponent(id)}/reset-password`,
        {
          method: 'POST',
          body: dto,
        },
      );
      if (afterMutate) {
        await afterMutate();
      }
    },
    bulkImport: async (dto: BulkImportUsersRequestDto) => {
      const result = await http.request<BulkImportUsersResultDto>('/users/import', {
        method: 'POST',
        body: dto,
      });
      if (!dto.dryRun && afterMutate) {
        await afterMutate();
      }
      return result;
    },
  };
}

function buildCoursesListPath(query?: CoursesListQuery): string {
  if (!query) {
    return '/courses';
  }
  const params = new URLSearchParams();
  if (query.search && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.status) {
    params.set('status', query.status);
  }
  const qs = params.toString();
  return qs.length > 0 ? `/courses?${qs}` : '/courses';
}

function buildClassesListPath(query?: ClassesListQuery): string {
  if (!query) {
    return '/classes';
  }
  const params = new URLSearchParams();
  if (query.search && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.status) {
    params.set('status', query.status);
  }
  if (typeof query.year === 'number' && Number.isFinite(query.year)) {
    params.set('year', String(query.year));
  }
  if (query.courseId) {
    params.set('courseId', query.courseId);
  }
  if (query.termCode) {
    params.set('termCode', query.termCode);
  }
  if (query.scope) {
    params.set('scope', query.scope);
  }
  const qs = params.toString();
  return qs.length > 0 ? `/classes?${qs}` : '/classes';
}

export function resolveApiAssetUrl(rawUrl: string): string {
  if (!rawUrl) {
    return rawUrl;
  }
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('blob:')) {
    return rawUrl;
  }
  const baseUrl = getApiBaseUrl();
  if (rawUrl.startsWith('/uploads/')) {
    return `${baseUrl}${rawUrl}`;
  }
  if (
    baseUrl.length > 0 &&
    (rawUrl === baseUrl || rawUrl.startsWith(`${baseUrl}/`))
  ) {
    return rawUrl;
  }
  const origin = baseUrl.replace(/\/api\/?$/, '');
  return rawUrl.startsWith('/') ? `${origin}${rawUrl}` : `${origin}/${rawUrl}`;
}

function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
}

export function createCoursesNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): CoursesProviderNamespace {
  const withAfterMutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const res = await fn();
    if (afterMutate) {
      await afterMutate();
    }
    return res;
  };

  return {
    list: (query?: CoursesListQuery) =>
      http.request<CourseEntity[]>(buildCoursesListPath(query)),
    getById: (id: string) =>
      http.request<CourseEntity>(`/courses/${encodeURIComponent(id)}`),
    create: (dto: CreateCourseRequestDto) =>
      withAfterMutate(() =>
        http.request<CourseEntity>('/courses', { method: 'POST', body: dto }),
      ),
    update: (id: string, dto: UpdateCourseRequestDto) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(`/courses/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: dto,
        }),
      ),
    remove: (id: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(`/courses/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      }),
    createChapter: (courseId: string, dto: CreateChapterRequestDto) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters`,
          { method: 'POST', body: dto },
        ),
      ),
    updateChapter: (
      courseId: string,
      chapterId: string,
      dto: UpdateChapterRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}`,
          { method: 'PATCH', body: dto },
        ),
      ),
    removeChapter: (courseId: string, chapterId: string, confirm?: boolean) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}${confirm ? '?confirm=true' : ''}`,
          { method: 'DELETE' },
        ),
      ),
    reorderChapters: (courseId: string, dto: ReorderIdsRequestDto) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/reorder`,
          { method: 'PATCH', body: dto },
        ),
      ),
    createLesson: (
      courseId: string,
      chapterId: string,
      dto: CreateLessonRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons`,
          { method: 'POST', body: dto },
        ),
      ),
    updateLesson: (
      courseId: string,
      chapterId: string,
      lessonId: string,
      dto: UpdateLessonRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}`,
          { method: 'PATCH', body: dto },
        ),
      ),
    removeLesson: (
      courseId: string,
      chapterId: string,
      lessonId: string,
      confirm?: boolean,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}${confirm ? '?confirm=true' : ''}`,
          { method: 'DELETE' },
        ),
      ),
    reorderLessons: (
      courseId: string,
      chapterId: string,
      dto: ReorderIdsRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/reorder`,
          { method: 'PATCH', body: dto },
        ),
      ),
    addLessonVideo: (
      courseId: string,
      lessonId: string,
      dto: AddLessonVideoRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/media`,
          {
            method: 'POST',
            body: { kind: 'video', type: 'video', ...dto },
          },
        ),
      ),
    addLessonMaterial: (
      courseId: string,
      lessonId: string,
      dto: AddLessonMaterialRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/media`,
          {
            method: 'POST',
            body: { kind: 'material', type: 'material', ...dto },
          },
        ),
      ),
    uploadLessonMaterial: (
      courseId: string,
      lessonId: string,
      file: File,
      title?: string,
    ) =>
      withAfterMutate(() => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('kind', 'material');
        formData.append('type', 'material');
        if (title && title.trim().length > 0) {
          formData.append('title', title.trim());
        }
        return http.uploadFormData<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/media`,
          formData,
        );
      }),
    removeLessonMedia: (
      courseId: string,
      lessonId: string,
      mediaId: string,
      type: 'video' | 'material',
      confirm?: boolean,
    ) =>
      withAfterMutate(() => {
        const params = new URLSearchParams({ type });
        if (confirm) {
          params.set('confirm', 'true');
        }
        return http.request<CourseEntity>(
          `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/media/${encodeURIComponent(mediaId)}?${params.toString()}`,
          { method: 'DELETE' },
        );
      }),
    downloadMaterial: async (
      courseId: string,
      materialId: string,
      fallbackUrl?: string,
      filename?: string,
    ) => {
      const result = await http.downloadProtectedFile(
        `/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/download`,
        filename || 'tai-lieu',
      );
      if (afterMutate) {
        await afterMutate();
      }
      if (result.kind === 'blob') {
        triggerBrowserBlobDownload(result.blob, result.filename);
        return {};
      }
      const payload = (result.data && typeof result.data === 'object'
        ? result.data
        : {}) as { url?: string; downloadCount?: number };
      const targetUrl = payload.url || fallbackUrl;
      if (targetUrl && typeof window !== 'undefined') {
        window.open(resolveApiAssetUrl(targetUrl), '_blank', 'noopener,noreferrer');
      }
      return payload;
    },
  };
}

export function createClassesNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): ClassesProviderNamespace {
  const withAfterMutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const res = await fn();
    if (afterMutate) {
      await afterMutate();
    }
    return res;
  };

  return {
    lookupLecturers: () =>
      http.request<LecturerOptionDto[]>('/classes/lookup/lecturers'),
    listYears: () => http.request<number[]>('/classes/lookup/years'),
    list: (query?: ClassesListQuery) =>
      http.request<ClassWithDetailsDto[]>(buildClassesListPath(query)),
    getById: (id: string) =>
      http.request<ClassWithDetailsDto>(`/classes/${encodeURIComponent(id)}`),
    create: (dto: CreateClassRequestDto) =>
      withAfterMutate(() =>
        http.request<ClassWithDetailsDto>('/classes', {
          method: 'POST',
          body: dto,
        }),
      ),
    update: (id: string, dto: UpdateClassRequestDto) =>
      withAfterMutate(() =>
        http.request<ClassWithDetailsDto>(`/classes/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: dto,
        }),
      ),
    remove: (id: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(`/classes/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      }),
    listEnrollments: (classId: string) =>
      http.request<ClassEnrollmentItemDto[]>(
        `/classes/${encodeURIComponent(classId)}/enrollments`,
      ),
    enrollStudent: (classId: string, dto: EnrollStudentRequestDto) =>
      withAfterMutate(() =>
        http.request<ClassEnrollmentItemDto>(
          `/classes/${encodeURIComponent(classId)}/enrollments`,
          { method: 'POST', body: dto },
        ),
      ),
    removeEnrollment: (classId: string, studentId: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(
          `/classes/${encodeURIComponent(classId)}/enrollments/${encodeURIComponent(studentId)}`,
          { method: 'DELETE' },
        );
      }),
    importEnrollments: async (classId: string, dto: EnrollImportRequestDto) => {
      const res = await http.request<EnrollImportResultDto>(
        `/classes/${encodeURIComponent(classId)}/enroll-import`,
        { method: 'POST', body: dto },
      );
      if (!dto.dryRun && afterMutate) {
        await afterMutate();
      }
      return res;
    },
    listMaterials: (classId: string) =>
      http.request<ClassMaterialQuotaDto>(
        `/classes/${encodeURIComponent(classId)}/materials`,
      ),
    uploadMaterial: (
      classId: string,
      file: File,
      options?: { title?: string; chapterId?: string },
    ) =>
      withAfterMutate(() => {
        const formData = new FormData();
        formData.append('file', file);
        if (options?.title && options.title.trim().length > 0) {
          formData.append('title', options.title.trim());
        }
        if (options?.chapterId && options.chapterId.trim().length > 0) {
          formData.append('chapterId', options.chapterId.trim());
        }
        return http.uploadFormData<ClassMaterialQuotaDto>(
          `/classes/${encodeURIComponent(classId)}/materials`,
          formData,
        );
      }),
    removeMaterial: (classId: string, materialId: string) =>
      withAfterMutate(() =>
        http.request<ClassMaterialQuotaDto>(
          `/classes/${encodeURIComponent(classId)}/materials/${encodeURIComponent(materialId)}`,
          { method: 'DELETE' },
        ),
      ),
  };
}

export function createProgressNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): ProgressProviderNamespace {
  return {
    updateVideoProgress: async (
      videoId: string,
      dto: UpdateVideoProgressRequestDto,
    ) => {
      const res = await http.request<UpdateVideoProgressResponseDto>(
        `/videos/${encodeURIComponent(videoId)}/progress`,
        { method: 'POST', body: dto },
      );
      if (afterMutate) {
        await afterMutate();
      }
      return res;
    },
    getMyProgress: () =>
      http.request<StudentCourseProgressSummaryDto[]>('/progress/me'),
    getClassLearningView: (classId: string) =>
      http.request<ClassLearningViewDto>(
        `/progress/classes/${encodeURIComponent(classId)}/learning`,
      ),
    getClassStudentProgress: (classId: string) =>
      http.request<StudentClassProgressRowDto[]>(
        `/classes/${encodeURIComponent(classId)}/progress`,
      ),
  };
}

function buildQueryPath(
  basePath: string,
  query?: { classId?: string; chapterId?: string },
): string {
  if (!query) {
    return basePath;
  }
  const params = new URLSearchParams();
  if (query.classId) {
    params.set('classId', query.classId);
  }
  if (query.chapterId) {
    params.set('chapterId', query.chapterId);
  }
  const qs = params.toString();
  return qs.length > 0 ? `${basePath}?${qs}` : basePath;
}

export function createQuizzesNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): QuizzesProviderNamespace {
  const withAfterMutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const res = await fn();
    if (afterMutate) {
      await afterMutate();
    }
    return res;
  };

  return {
    list: (query?: QuizzesListQuery) =>
      http.request<QuizListItemDto[]>(buildQueryPath('/quizzes', query)),
    getById: (id: string) =>
      http.request<QuizEntity>(`/quizzes/${encodeURIComponent(id)}`),
    create: (dto: CreateQuizRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizEntity>('/quizzes', { method: 'POST', body: dto }),
      ),
    update: (id: string, dto: UpdateQuizRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizEntity>(`/quizzes/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: dto,
        }),
      ),
    remove: (id: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(`/quizzes/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      }),
    importQuestions: (dto: ImportQuizQuestionsRequestDto) =>
      http.request<ImportQuizQuestionsResultDto>('/quizzes/import', {
        method: 'POST',
        body: dto,
      }),
    publish: (id: string) =>
      withAfterMutate(() =>
        http.request<QuizEntity>(`/quizzes/${encodeURIComponent(id)}/publish`, {
          method: 'POST',
        }),
      ),
    duplicate: (id: string, dto: DuplicateQuizRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizEntity>(
          `/quizzes/${encodeURIComponent(id)}/duplicate`,
          { method: 'POST', body: dto },
        ),
      ),
    grantExtraAttempt: (id: string, dto: GrantExtraAttemptRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizEntity>(
          `/quizzes/${encodeURIComponent(id)}/grant-attempt`,
          { method: 'POST', body: dto },
        ),
      ),
    updateLock: (id: string, dto: UpdateQuizLockRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizListItemDto>(
          `/quizzes/${encodeURIComponent(id)}/lock`,
          { method: 'PATCH', body: dto },
        ),
      ),
    startAttempt: (id: string) =>
      withAfterMutate(() =>
        http.request<QuizAttemptRuntimeDto>(
          `/quizzes/${encodeURIComponent(id)}/start`,
          { method: 'POST' },
        ),
      ),
    getResults: (id: string) =>
      http.request<StudentQuizResultsSummaryDto>(
        `/quizzes/${encodeURIComponent(id)}/results`,
      ),
    resumeAttempt: (attemptId: string) =>
      http.request<QuizAttemptRuntimeDto>(
        `/attempts/${encodeURIComponent(attemptId)}/resume`,
      ),
    saveAnswers: (attemptId: string, dto: SaveQuizAnswersRequestDto) =>
      withAfterMutate(() =>
        http.request<SaveQuizAnswersResponseDto>(
          `/attempts/${encodeURIComponent(attemptId)}/answers`,
          {
            method: 'PATCH',
            body: dto,
            idempotencyKey: dto.idempotencyKey,
          },
        ),
      ),
    submitAttempt: (attemptId: string, dto?: SubmitQuizRequestDto) =>
      withAfterMutate(() =>
        http.request<QuizAttemptResultDetailDto>(
          `/attempts/${encodeURIComponent(attemptId)}/submit`,
          {
            method: 'POST',
            body: dto ?? {},
            idempotencyKey: dto?.idempotencyKey,
          },
        ),
      ),
    getAttemptResult: (attemptId: string) =>
      http.request<QuizAttemptResultDetailDto>(
        `/attempts/${encodeURIComponent(attemptId)}/result`,
      ),
  };
}

export function createAssignmentsNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): AssignmentsProviderNamespace {
  const withAfterMutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const res = await fn();
    if (afterMutate) {
      await afterMutate();
    }
    return res;
  };

  return {
    list: (query?: AssignmentsListQuery) =>
      http.request<AssignmentListItemDto[]>(buildQueryPath('/assignments', query)),
    getById: (id: string) =>
      http.request<AssignmentListItemDto>(
        `/assignments/${encodeURIComponent(id)}`,
      ),
    create: (dto: CreateAssignmentRequestDto) =>
      withAfterMutate(() =>
        http.request<AssignmentEntity>('/assignments', {
          method: 'POST',
          body: dto,
        }),
      ),
    update: (id: string, dto: UpdateAssignmentRequestDto) =>
      withAfterMutate(() =>
        http.request<AssignmentEntity>(
          `/assignments/${encodeURIComponent(id)}`,
          { method: 'PATCH', body: dto },
        ),
      ),
    remove: (id: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(`/assignments/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
      }),
    submit: (assignmentId: string, file: File, idempotencyKey?: string) =>
      withAfterMutate(() => {
        const formData = new FormData();
        formData.append('file', file);
        return http.uploadFormData<SubmissionEntity>(
          `/assignments/${encodeURIComponent(assignmentId)}/submit`,
          formData,
          { idempotencyKey },
        );
      }),
    listSubmissions: (assignmentId: string) =>
      http.request<AssignmentGradingBoardDto>(
        `/assignments/${encodeURIComponent(assignmentId)}/submissions`,
      ),
    gradeByStudent: (
      assignmentId: string,
      studentId: string,
      dto: GradeSubmissionRequestDto,
    ) =>
      withAfterMutate(() =>
        http.request<SubmissionEntity>(
          `/assignments/${encodeURIComponent(assignmentId)}/grade/${encodeURIComponent(studentId)}`,
          { method: 'PATCH', body: dto },
        ),
      ),
    gradeSubmission: (submissionId: string, dto: GradeSubmissionRequestDto) =>
      withAfterMutate(() =>
        http.request<SubmissionEntity>(
          `/submissions/${encodeURIComponent(submissionId)}/grade`,
          { method: 'PATCH', body: dto },
        ),
      ),
    publishGrades: (assignmentId: string, dto?: PublishGradesRequestDto) =>
      withAfterMutate(() =>
        http.request<
          AssignmentGradingBoardDto | SubmissionEntity[] | { publishedCount?: number }
        >(`/assignments/${encodeURIComponent(assignmentId)}/publish-grades`, {
          method: 'POST',
          body: dto ?? {},
        }),
      ),
    downloadSubmissionFile: async (
      submissionId: string,
      fileUrl?: string | null,
      filename?: string | null,
    ) => {
      let targetPath = `/submissions/${encodeURIComponent(submissionId)}/download`;
      if (fileUrl && fileUrl.trim().length > 0) {
        if (fileUrl.startsWith('/api/')) {
          targetPath = fileUrl.slice(4);
        } else if (fileUrl.startsWith('/uploads/')) {
          targetPath = resolveApiAssetUrl(fileUrl);
        } else {
          targetPath = fileUrl;
        }
      }
      const result = await http.downloadProtectedFile(
        targetPath,
        filename || 'bai-nop',
      );
      if (result.kind === 'blob') {
        triggerBrowserBlobDownload(result.blob, result.filename);
        return;
      }
      const payload = (result.data && typeof result.data === 'object'
        ? result.data
        : {}) as { url?: string };
      if (payload.url && typeof window !== 'undefined') {
        window.open(
          resolveApiAssetUrl(payload.url),
          '_blank',
          'noopener,noreferrer',
        );
      }
    },
  };
}

export function createAnalyticsNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): AnalyticsProviderNamespace {
  return {
    getStudentDashboard: () =>
      http.request<StudentDashboardResponseDto>('/analytics/student/dashboard'),
    getClassMonitor: (classId: string) =>
      http.request<ClassMonitorResponseDto>(
        `/analytics/classes/${encodeURIComponent(classId)}/monitor`,
      ),
    getClosurePreview: (classId: string) =>
      http.request<ClassClosurePreviewDto>(
        `/classes/${encodeURIComponent(classId)}/closure-preview`,
      ),
    closeClass: async (classId: string) => {
      const closed = await http.request<ClassWithDetailsDto>(
        `/classes/${encodeURIComponent(classId)}/close`,
        { method: 'POST' },
      );
      if (afterMutate) {
        await afterMutate();
      }
      return closed;
    },
    exportGradesExcel: async (classId: string, fallbackFilename?: string) => {
      const result = await http.downloadProtectedFile(
        `/classes/${encodeURIComponent(classId)}/grades/export`,
        fallbackFilename || `bao-cao-hoan-thanh-${classId}.xlsx`,
      );
      if (result.kind === 'blob') {
        triggerBrowserBlobDownload(result.blob, result.filename);
      }
    },
  };
}

export function createClassPostsNamespace(
  http: HttpClient,
  afterMutate?: () => Promise<void>,
): ClassPostsProviderNamespace {
  const withAfterMutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const res = await fn();
    if (afterMutate) {
      await afterMutate();
    }
    return res;
  };

  return {
    list: (classId: string, type?: ClassPostType) => {
      const qs = type ? `?type=${encodeURIComponent(type)}` : '';
      return http.request<ClassPostEntity[]>(
        `/classes/${encodeURIComponent(classId)}/posts${qs}`,
      );
    },
    create: (
      classId: string,
      dto: CreateClassPostRequestDto,
      files?: File[],
    ) =>
      withAfterMutate(() => {
        if (files && files.length > 0) {
          const formData = new FormData();
          formData.append('type', dto.type);
          formData.append('title', dto.title);
          formData.append('content', dto.content);
          if (dto.deadline) {
            formData.append('deadline', dto.deadline);
          }
          if (typeof dto.isPinned === 'boolean') {
            formData.append('isPinned', String(dto.isPinned));
          }
          if (dto.externalLinks && dto.externalLinks.length > 0) {
            formData.append('externalLinks', JSON.stringify(dto.externalLinks));
          }
          for (const file of files) {
            formData.append('files', file);
          }
          return http.uploadFormData<ClassPostEntity>(
            `/classes/${encodeURIComponent(classId)}/posts`,
            formData,
          );
        }
        return http.request<ClassPostEntity>(
          `/classes/${encodeURIComponent(classId)}/posts`,
          { method: 'POST', body: dto },
        );
      }),
    update: (classId: string, postId: string, dto: UpdateClassPostRequestDto) =>
      withAfterMutate(() =>
        http.request<ClassPostEntity>(
          `/classes/${encodeURIComponent(classId)}/posts/${encodeURIComponent(postId)}`,
          { method: 'PATCH', body: dto },
        ),
      ),
    remove: (classId: string, postId: string) =>
      withAfterMutate(async () => {
        await http.request<unknown>(
          `/classes/${encodeURIComponent(classId)}/posts/${encodeURIComponent(postId)}`,
          { method: 'DELETE' },
        );
      }),
  };
}

function buildAuditLogsListPath(query?: AuditLogsQueryDto): string {
  if (!query) {
    return '/audit-logs';
  }
  const params = new URLSearchParams();
  if (query.from) {
    params.set('from', query.from);
  }
  if (query.to) {
    params.set('to', query.to);
  }
  if (query.actorId) {
    params.set('actorId', query.actorId);
  }
  if (query.action) {
    params.set('action', query.action);
  }
  if (query.targetType) {
    params.set('targetType', query.targetType);
  }
  if (query.search && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (typeof query.page === 'number' && Number.isFinite(query.page)) {
    params.set('page', String(query.page));
  }
  if (typeof query.limit === 'number' && Number.isFinite(query.limit)) {
    params.set('limit', String(query.limit));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/audit-logs?${qs}` : '/audit-logs';
}

export function createAuditLogsNamespace(
  http: HttpClient,
): AuditLogsProviderNamespace {
  return {
    list: (query?: AuditLogsQueryDto) =>
      http.request<AuditLogsListResponseDto>(buildAuditLogsListPath(query)),
  };
}

export class RestApiDataProvider implements IDataProvider {
  public readonly mode = RuntimeMode.DB_FULL;
  public readonly system: SystemProviderNamespace;
  public readonly auth: AuthProviderNamespace;
  public readonly users: UsersProviderNamespace;
  public readonly courses: CoursesProviderNamespace;
  public readonly classes: ClassesProviderNamespace;
  public readonly progress: ProgressProviderNamespace;
  public readonly quizzes: QuizzesProviderNamespace;
  public readonly assignments: AssignmentsProviderNamespace;
  public readonly classPosts: ClassPostsProviderNamespace;
  public readonly analytics: AnalyticsProviderNamespace;
  public readonly auditLogs: AuditLogsProviderNamespace;

  constructor(private readonly http: HttpClient = sharedHttpClient) {
    this.system = {
      getState: () => this.http.request<SystemStateDto>('/system/state'),
      updateConfig: (dto: UpdateSystemConfigDto) =>
        this.http.request<SystemStateDto>('/system/config', {
          method: 'PATCH',
          body: dto,
        }),
      seedDemo: () =>
        this.http.request<SystemStateDto>('/demo/seed', {
          method: 'POST',
        }),
      resetDemo: () =>
        this.http.request<SystemStateDto>('/demo/reset', {
          method: 'POST',
        }),
      getSnapshot: () =>
        this.http.request<DemoSnapshotPayload>('/demo/snapshot'),
      syncSnapshot: (payload: DemoSnapshotPayload) =>
        this.http.request<SystemStateDto>('/demo/sync', {
          method: 'POST',
          body: payload,
        }),
    };

    this.auth = createAuthNamespace(this.http);
    this.users = createUsersNamespace(this.http);
    this.courses = createCoursesNamespace(this.http);
    this.classes = createClassesNamespace(this.http);
    this.progress = createProgressNamespace(this.http);
    this.quizzes = createQuizzesNamespace(this.http);
    this.assignments = createAssignmentsNamespace(this.http);
    this.classPosts = createClassPostsNamespace(this.http);
    this.analytics = createAnalyticsNamespace(this.http);
    this.auditLogs = createAuditLogsNamespace(this.http);
  }
}
