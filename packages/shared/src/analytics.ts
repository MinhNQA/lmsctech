import { ChapterProgressSummaryDto, ClassWithDetailsDto } from './courses';
import { AuditLogEntity } from './entities';
import { AuditAction, ClassPostType, ClassStatus } from './enums';

export interface StudentPendingItemDto {
  type: 'QUIZ' | 'FORUM_TASK';
  id: string;
  title: string;
  dueAt?: string;
  chapterId?: string;
}

export interface StudentContinueLessonDto {
  classId: string;
  classCode: string;
  className: string;
  courseTitle: string;
  chapterId: string;
  chapterTitle: string;
  lessonId: string;
  lessonTitle: string;
  videoId?: string | null;
  videoPercent: number;
  completionPercent: number;
}

export interface StudentUpcomingForumTaskDto {
  id: string;
  classId: string;
  title: string;
  type: ClassPostType;
  deadline: string;
  attachmentCount: number;
}

export interface StudentQuizScoreItemDto {
  quizId: string;
  title: string;
  chapterId: string;
  attemptsUsed: number;
  bestScore: number | null;
  scorePercent: number | null;
  passed: boolean;
  isLockedForStudent?: boolean;
  lockReason?: string | null;
}

export interface StudentCourseDashboardItemDto {
  classId: string;
  classCode: string;
  className: string;
  courseTitle: string;
  lecturerName: string;
  year: number;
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
  nextLesson: StudentContinueLessonDto | null;
  upcomingForumTasks: StudentUpcomingForumTaskDto[];
  chapters: ChapterProgressSummaryDto[];
  quizzes: StudentQuizScoreItemDto[];
  pendingItems: StudentPendingItemDto[];
}

export interface StudentDashboardResponseDto {
  studentId: string;
  studentCode?: string;
  fullName: string;
  totalClasses: number;
  completedClassesCount: number;
  averageVideoPercent: number;
  averageCompletionPercent: number;
  totalPendingItems: number;
  continueLessons: StudentContinueLessonDto[];
  courses: StudentCourseDashboardItemDto[];
}

export interface CompletionDistributionBucketDto {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface LecturerStudentProgressDetailDto {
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
  quizScores: {
    quizId: string;
    title: string;
    bestScore: number | null;
    scorePercent: number | null;
    passed: boolean;
    isLockedForStudent: boolean;
  }[];
  pendingCount: number;
}

export interface ClassMonitorResponseDto {
  classInfo: ClassWithDetailsDto;
  totalStudents: number;
  completedStudentCount: number;
  incompleteStudentCount: number;
  averageVideoPercent: number;
  averageCompletionPercent: number;
  completionDistribution: CompletionDistributionBucketDto[];
  students: LecturerStudentProgressDetailDto[];
}

export interface ClosureBlockerDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  itemType: 'QUIZ';
  itemId: string;
  itemTitle: string;
  reason: string;
}

export interface GradebookColumnDto {
  id: string;
  type: 'QUIZ';
  title: string;
}

export interface GradebookQuizResultCell {
  score: number | null;
  passed: boolean;
  status: 'Đạt' | 'Chưa đạt' | 'Chưa làm';
}

export interface GradebookRowDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  email: string;
  videoPercent: number;
  completionPercent: number;
  passedQuizzes: number;
  totalQuizzes: number;
  isCompleted: boolean;
  quizResults: Record<string, GradebookQuizResultCell>;
}

export interface ClassClosurePreviewDto {
  classInfo: ClassWithDetailsDto;
  canClose: boolean;
  alreadyClosed: boolean;
  blockers: ClosureBlockerDto[];
  columns: GradebookColumnDto[];
  rows: GradebookRowDto[];
  note: string;
}

export interface AuditLogsQueryDto {
  from?: string;
  to?: string;
  actorId?: string;
  action?: AuditAction;
  targetType?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AuditLogsListResponseDto {
  items: AuditLogEntity[];
  total: number;
  page: number;
  limit: number;
}
