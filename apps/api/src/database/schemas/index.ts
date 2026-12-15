import { Schema } from 'mongoose';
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
} from '@lms/shared';

export const COLLECTION_NAMES = {
  users: 'users',
  courses: 'courses',
  classes: 'classes',
  enrollments: 'enrollments',
  video_progress: 'video_progress',
  quizzes: 'quizzes',
  quiz_attempts: 'quiz_attempts',
  assignments: 'assignments',
  submissions: 'submissions',
  class_posts: 'class_posts',
  audit_logs: 'audit_logs',
} as const;

export type CollectionName = keyof typeof COLLECTION_NAMES;

const baseSchemaOptions = {
  versionKey: false,
  strict: true,
} as const;

export const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true },
    phone: { type: String },
    address: { type: String },
    role: { type: String, enum: Object.values(UserRole), required: true },
    studentCode: { type: String, unique: true, sparse: true },
    status: { type: String, enum: Object.values(UserStatus), required: true },
    failedLoginCount: { type: Number, required: true, default: 0 },
    lockedUntil: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);

export const CourseSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    subjectCode: { type: String, required: true },
    subjectName: { type: String, required: true },
    credits: { type: Number, required: true },
    description: { type: String },
    status: { type: String, enum: Object.values(CourseStatus), required: true },
    chapters: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);

export const ClassSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, index: true },
    courseId: { type: String, required: true, index: true },
    subjectCode: { type: String, required: true },
    termCode: { type: String, required: true, index: true },
    year: {
      type: Number,
      required: true,
      default: () => new Date().getFullYear(),
      index: true,
    },
    lecturerId: { type: String, required: true, index: true },
    maxStudents: { type: Number, required: true },
    schedule: { type: String },
    description: { type: String },
    status: {
      type: String,
      enum: Object.values(ClassStatus),
      required: true,
      index: true,
    },
    closedAt: { type: String, default: null },
    supplementaryUsedBytes: { type: Number, required: true, default: 0 },
    supplementaryMaterials: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
ClassSchema.index({ year: -1, status: 1, name: 1 });

export const EnrollmentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    classId: { type: String, required: true },
    studentId: { type: String, required: true },
    enrolledAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
EnrollmentSchema.index({ classId: 1, studentId: 1 }, { unique: true });

export const VideoProgressSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    studentId: { type: String, required: true },
    classId: { type: String, required: true },
    courseId: { type: String, required: true },
    chapterId: { type: String, required: true },
    videoId: { type: String, required: true },
    durationSec: { type: Number, required: true },
    watchedIntervals: { type: [Schema.Types.Mixed], default: [] },
    watchedSec: { type: Number, required: true, default: 0 },
    percent: { type: Number, required: true, default: 0 },
    lastPositionSec: { type: Number, required: true, default: 0 },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
VideoProgressSchema.index(
  { studentId: 1, classId: 1, videoId: 1 },
  { unique: true },
);

export const QuizSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    classId: { type: String, required: true },
    chapterId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String },
    status: { type: String, enum: Object.values(QuizStatus), required: true },
    durationMin: { type: Number, required: true },
    openAt: { type: String, required: true },
    closeAt: { type: String, required: true },
    maxAttempts: { type: Number, default: null },
    shuffleQuestions: { type: Boolean, required: true, default: false },
    shuffleOptions: { type: Boolean, required: true, default: false },
    showAnswersPolicy: {
      type: String,
      enum: ['AFTER_CLOSE', 'AFTER_SUBMIT', 'NEVER'],
      required: true,
    },
    isLockedForClass: { type: Boolean, default: false },
    lockedStudentIds: { type: [String], default: [] },
    extraAttemptGrants: { type: [Schema.Types.Mixed], default: [] },
    questions: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
QuizSchema.index({ classId: 1, chapterId: 1 });

export const QuizAttemptSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    quizId: { type: String, required: true },
    classId: { type: String, required: true },
    studentId: { type: String, required: true },
    attemptNo: { type: Number, required: true },
    status: {
      type: String,
      enum: Object.values(AttemptStatus),
      required: true,
    },
    startedAt: { type: String, required: true },
    serverEndsAt: { type: String, required: true },
    submittedAt: { type: String, default: null },
    submitReason: { type: String, default: null },
    answers: { type: [Schema.Types.Mixed], default: [] },
    score: { type: Number, default: null },
    lastIdempotencyKey: { type: String },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
QuizAttemptSchema.index(
  { quizId: 1, studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: AttemptStatus.DANG_LAM },
  },
);
QuizAttemptSchema.index(
  { quizId: 1, studentId: 1, attemptNo: 1 },
  { unique: true },
);

export const AssignmentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    classId: { type: String, required: true, index: true },
    chapterId: { type: String },
    title: { type: String, required: true },
    description: { type: String, required: true },
    attachments: { type: [Schema.Types.Mixed], default: [] },
    openAt: { type: String, required: true },
    deadline: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);

export const SubmissionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    assignmentId: { type: String, required: true },
    classId: { type: String, required: true },
    studentId: { type: String, required: true },
    fileUrl: { type: String, default: null },
    fileName: { type: String, default: null },
    mimeType: { type: String, default: null },
    sizeBytes: { type: Number, default: null },
    submittedAt: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(SubmissionStatus),
      required: true,
    },
    score: { type: Number, default: null },
    isAbsent: { type: Boolean, required: true, default: false },
    comment: { type: String },
    isPublished: { type: Boolean, required: true, default: false },
    publishedEditCount: { type: Number, required: true, default: 0 },
    gradeHistory: { type: [Schema.Types.Mixed], default: [] },
    lastIdempotencyKey: { type: String },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
SubmissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

export const AuditLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    actorId: { type: String, required: true },
    actorUsername: { type: String, required: true },
    actorRole: { type: String, enum: Object.values(UserRole), required: true },
    action: { type: String, enum: Object.values(AuditAction), required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true },
    oldValue: { type: Schema.Types.Mixed, default: null },
    newValue: { type: Schema.Types.Mixed, default: null },
    reason: { type: String, default: null },
    ip: { type: String },
    createdAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1 });

export const ClassPostSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    classId: { type: String, required: true, index: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, enum: Object.values(UserRole), required: true },
    type: { type: String, enum: Object.values(ClassPostType), required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    deadline: { type: String, default: null },
    isPinned: { type: Boolean, default: false },
    attachments: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseSchemaOptions,
);
ClassPostSchema.index({ classId: 1, isPinned: -1, createdAt: -1 });
ClassPostSchema.index({ classId: 1, deadline: 1 });

export const COLLECTION_SCHEMAS: Record<CollectionName, Schema> = {
  users: UserSchema,
  courses: CourseSchema,
  classes: ClassSchema,
  enrollments: EnrollmentSchema,
  video_progress: VideoProgressSchema,
  quizzes: QuizSchema,
  quiz_attempts: QuizAttemptSchema,
  assignments: AssignmentSchema,
  submissions: SubmissionSchema,
  class_posts: ClassPostSchema,
  audit_logs: AuditLogSchema,
};
