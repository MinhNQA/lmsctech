import {
  AssignmentEntity,
  AuditLogEntity,
  ClassEntity,
  ClassPostEntity,
  CourseEntity,
  EnrollmentEntity,
  QuizAttemptEntity,
  QuizEntity,
  SubmissionEntity,
  UserEntity,
  VideoProgressEntity,
} from './entities';
import { RuntimeMode } from './enums';

export interface CollectionCounts {
  users: number;
  courses: number;
  classes: number;
  enrollments: number;
  video_progress: number;
  quizzes: number;
  quiz_attempts: number;
  assignments: number;
  submissions: number;
  class_posts?: number;
  audit_logs: number;
}

export interface SystemStateDto {
  dbEnabled: boolean;
  dbConnected: boolean;
  runtimeMode: RuntimeMode;
  stateVersion: number;
  seeded: boolean;
  demoControlEnabled: boolean;
  counts: CollectionCounts;
  lastUpdatedAt: string;
}

export interface UpdateSystemConfigDto {
  dbEnabled?: boolean;
  runtimeMode?: RuntimeMode;
  mongoUri?: string;
}

export interface DemoSnapshotCollections {
  users: UserEntity[];
  courses: CourseEntity[];
  classes: ClassEntity[];
  enrollments: EnrollmentEntity[];
  video_progress: VideoProgressEntity[];
  quizzes: QuizEntity[];
  quiz_attempts: QuizAttemptEntity[];
  assignments: AssignmentEntity[];
  submissions: SubmissionEntity[];
  class_posts?: ClassPostEntity[];
  audit_logs: AuditLogEntity[];
}

export interface DemoSnapshotPayload {
  stateVersion: number;
  exportedAt: string;
  collections: DemoSnapshotCollections;
}

export interface ApiErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
  timestamp: string;
  path: string;
}
