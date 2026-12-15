import {
  ClassEntity,
  CourseEntity,
  MaterialItem,
  VideoProgressEntity,
  WatchedInterval,
} from './entities';
import { ClassPostType, ClassStatus, CourseStatus } from './enums';

export interface CreateCourseRequestDto {
  code: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  credits: number;
  description?: string;
  status?: CourseStatus;
}

export interface UpdateCourseRequestDto {
  title?: string;
  subjectCode?: string;
  subjectName?: string;
  credits?: number;
  description?: string;
  status?: CourseStatus;
}

export interface CreateChapterRequestDto {
  title: string;
  order?: number;
}

export interface UpdateChapterRequestDto {
  title?: string;
  order?: number;
}

export interface CreateLessonRequestDto {
  title: string;
  order?: number;
}

export interface UpdateLessonRequestDto {
  title?: string;
  order?: number;
}

export interface AddLessonVideoRequestDto {
  title: string;
  url: string;
  durationSec: number;
}

export interface AddLessonMaterialRequestDto {
  title: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ReorderIdsRequestDto {
  ids: string[];
}

export interface ClassWithDetailsDto extends ClassEntity {
  year: number;
  courseTitle: string;
  courseCode: string;
  lecturerName: string;
  enrolledCount: number;
  studentProgressPercent?: number;
}

export interface LecturerOptionDto {
  id: string;
  username: string;
  fullName: string;
  email: string;
}

export interface CreateClassRequestDto {
  code: string;
  name: string;
  courseId: string;
  termCode: string;
  year?: number;
  lecturerId: string;
  maxStudents: number;
  schedule?: string;
  description?: string;
}

export interface UpdateClassRequestDto {
  name?: string;
  termCode?: string;
  year?: number;
  lecturerId?: string;
  maxStudents?: number;
  schedule?: string;
  description?: string;
}

export interface EnrollStudentRequestDto {
  studentId?: string;
  studentCode?: string;
}

export interface EnrollImportRowDto {
  rowNumber?: number;
  studentCode: string;
}

export interface EnrollImportRequestDto {
  rows: EnrollImportRowDto[];
  dryRun?: boolean;
}

export interface EnrollImportRowResult {
  rowNumber: number;
  studentCode: string;
  studentId?: string;
  fullName?: string;
  valid: boolean;
  errors: string[];
}

export interface EnrollImportResultDto {
  dryRun: boolean;
  totalRows: number;
  validCount: number;
  errorCount: number;
  enrolledCount: number;
  currentEnrolled: number;
  maxStudents: number;
  rows: EnrollImportRowResult[];
}

export interface ClassEnrollmentItemDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  email: string;
  enrolledAt: string;
}

export interface ClassMaterialQuotaDto {
  classId: string;
  usedBytes: number;
  maxBytes: number;
  remainingBytes: number;
  materials: MaterialItem[];
}

export interface UpdateVideoProgressRequestDto {
  classId: string;
  courseId: string;
  chapterId: string;
  intervals: WatchedInterval[];
  lastPositionSec: number;
  durationSec?: number;
}

export interface VideoProgressDetailDto {
  videoId: string;
  lessonId: string;
  lessonTitle: string;
  title: string;
  url: string;
  durationSec: number;
  watchedSec: number;
  percent: number;
  lastPositionSec: number;
  watchedIntervals: WatchedInterval[];
}

export interface ChapterProgressSummaryDto {
  chapterId: string;
  chapterTitle: string;
  order: number;
  totalDurationSec: number;
  totalWatchedSec: number;
  percent: number;
  videoCount: number;
  quizUnlocked: boolean;
  bypassedNoVideo: boolean;
  videos: VideoProgressDetailDto[];
}

export interface UpdateVideoProgressResponseDto {
  progress: VideoProgressEntity;
  chapterSummary: ChapterProgressSummaryDto;
}

export interface ClassLearningViewDto {
  classInfo: ClassWithDetailsDto;
  course: CourseEntity;
  chapters: ChapterProgressSummaryDto[];
  overallVideoPercent: number;
  videoCompletionPercent: number;
  quizCompletionPercent: number;
  completionPercent: number;
  completedVideos: number;
  totalVideos: number;
  passedQuizzes: number;
  totalQuizzes: number;
  isCompleted: boolean;
  supplementaryMaterials: MaterialItem[];
}

export interface StudentCourseProgressSummaryDto {
  classId: string;
  classCode: string;
  className: string;
  courseTitle: string;
  lecturerName: string;
  year: number;
  schedule?: string;
  classStatus: ClassStatus;
  overallVideoPercent: number;
  videoCompletionPercent: number;
  quizCompletionPercent: number;
  completionPercent: number;
  completedVideos: number;
  totalVideos: number;
  passedQuizzes: number;
  totalQuizzes: number;
  isCompleted: boolean;
  chaptersUnlocked: number;
  totalChapters: number;
  chapters: ChapterProgressSummaryDto[];
}

export interface StudentClassProgressRowDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  email: string;
  overallVideoPercent: number;
  videoCompletionPercent: number;
  quizCompletionPercent: number;
  completionPercent: number;
  completedVideos: number;
  totalVideos: number;
  passedQuizzes: number;
  totalQuizzes: number;
  isCompleted: boolean;
  chaptersUnlocked: number;
  totalChapters: number;
}

export interface ClassPostExternalLinkDto {
  title: string;
  url: string;
}

export interface CreateClassPostRequestDto {
  type: ClassPostType;
  title: string;
  content: string;
  deadline?: string | null;
  isPinned?: boolean;
  externalLinks?: ClassPostExternalLinkDto[];
}

export interface UpdateClassPostRequestDto {
  type?: ClassPostType;
  title?: string;
  content?: string;
  deadline?: string | null;
  isPinned?: boolean;
}
