import {
  AttemptStatus,
  AuditAction,
  ClassPostType,
  ClassStatus,
  CourseStatus,
  QuizStatus,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from './enums';

export interface UserEntity {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string;
  address?: string;
  role: UserRole;
  studentCode?: string;
  status: UserStatus;
  failedLoginCount: number;
  lockedUntil?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

export interface VideoItem {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  viewCount: number;
}

export interface MaterialItem {
  id: string;
  title: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  downloadCount: number;
  uploadedBy?: string;
  chapterId?: string;
  uploadedAt?: string;
}

export interface LessonEntity {
  id: string;
  title: string;
  order: number;
  videos: VideoItem[];
  materials: MaterialItem[];
}

export interface ChapterEntity {
  id: string;
  title: string;
  order: number;
  lessons: LessonEntity[];
}

export interface CourseEntity {
  id: string;
  code: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  credits: number;
  description?: string;
  status: CourseStatus;
  chapters: ChapterEntity[];
  createdAt: string;
  updatedAt: string;
}

export interface ClassEntity {
  id: string;
  code: string;
  name: string;
  courseId: string;
  subjectCode: string;
  termCode: string;
  year?: number;
  lecturerId: string;
  maxStudents: number;
  schedule?: string;
  description?: string;
  status: ClassStatus;
  closedAt?: string | null;
  supplementaryUsedBytes: number;
  supplementaryMaterials: MaterialItem[];
  createdAt: string;
  updatedAt: string;
}

export interface EnrollmentEntity {
  id: string;
  classId: string;
  studentId: string;
  enrolledAt: string;
}

export type WatchedInterval = [number, number];

export interface VideoProgressEntity {
  id: string;
  studentId: string;
  classId: string;
  courseId: string;
  chapterId: string;
  videoId: string;
  durationSec: number;
  watchedIntervals: WatchedInterval[];
  watchedSec: number;
  percent: number;
  lastPositionSec: number;
  updatedAt: string;
}

export interface QuizOptionEntity {
  id: string;
  text: string;
  isCorrect?: boolean;
}

export interface QuizQuestionEntity {
  id: string;
  bankQuestionId?: string;
  subjectCode: string;
  topicTag?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  stem: string;
  options: QuizOptionEntity[];
  explanation?: string;
  version: number;
}

export interface ExtraAttemptGrant {
  studentId: string;
  extraAttempts: number;
  grantedBy: string;
  grantedAt: string;
}

export interface QuizEntity {
  id: string;
  classId: string;
  chapterId: string;
  title: string;
  description?: string;
  status: QuizStatus;
  durationMin: number;
  openAt: string;
  closeAt: string;
  maxAttempts: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showAnswersPolicy: 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER';
  isLockedForClass?: boolean;
  lockedStudentIds?: string[];
  extraAttemptGrants: ExtraAttemptGrant[];
  questions: QuizQuestionEntity[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizAnswerEntry {
  questionId: string;
  optionId: string;
  savedAt: string;
}

export interface QuizAttemptEntity {
  id: string;
  quizId: string;
  classId: string;
  studentId: string;
  attemptNo: number;
  status: AttemptStatus;
  startedAt: string;
  serverEndsAt: string;
  submittedAt?: string | null;
  submitReason?: 'MANUAL' | 'TIME_EXPIRED' | 'QUIZ_CLOSED' | null;
  answers: QuizAnswerEntry[];
  score?: number | null;
  lastIdempotencyKey?: string;
  updatedAt: string;
}

export interface AssignmentAttachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AssignmentEntity {
  id: string;
  classId: string;
  chapterId?: string;
  title: string;
  description: string;
  attachments: AssignmentAttachment[];
  openAt: string;
  deadline: string;
  createdAt: string;
  updatedAt: string;
}

export interface GradeHistoryEntry {
  oldScore?: number | null;
  newScore?: number | null;
  oldAbsent?: boolean;
  newAbsent?: boolean;
  oldComment?: string;
  newComment?: string;
  reason?: string;
  editedBy: string;
  editedAt: string;
}

export interface SubmissionEntity {
  id: string;
  assignmentId: string;
  classId: string;
  studentId: string;
  fileUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  submittedAt?: string | null;
  status: SubmissionStatus;
  score?: number | null;
  isAbsent: boolean;
  comment?: string;
  isPublished: boolean;
  publishedEditCount: number;
  gradeHistory: GradeHistoryEntry[];
  lastIdempotencyKey?: string;
  updatedAt: string;
}

export interface ClassPostAttachment {
  id: string;
  title: string;
  fileName: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export interface ClassPostEntity {
  id: string;
  classId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  type: ClassPostType;
  title: string;
  content: string;
  deadline?: string | null;
  isPinned?: boolean;
  attachments: ClassPostAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntity {
  id: string;
  actorId: string;
  actorUsername: string;
  actorRole: UserRole;
  action: AuditAction;
  targetType: string;
  targetId: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  ip?: string;
  createdAt: string;
}
