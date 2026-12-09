import { ChapterProgressSummaryDto, ClassWithDetailsDto } from './courses';
import { AuditLogEntity } from './entities';
import { AuditAction, ClassStatus } from './enums';

export interface StudentPendingItemDto {
  type: 'QUIZ' | 'ASSIGNMENT';
  id: string;
  title: string;
  dueAt?: string;
  chapterId?: string;
}

export interface StudentQuizScoreItemDto {
  quizId: string;
  title: string;
  chapterId: string;
  attemptsUsed: number;
  bestScore: number | null;
}

export interface StudentAssignmentScoreItemDto {
  assignmentId: string;
  title: string;
  deadline: string;
  status: string;
  score: number | null;
  isAbsent: boolean;
  isPublished: boolean;
}

export interface StudentCourseDashboardItemDto {
  classId: string;
  classCode: string;
  className: string;
  courseTitle: string;
  lecturerName: string;
  classStatus: ClassStatus;
  overallVideoPercent: number;
  chapters: ChapterProgressSummaryDto[];
  quizzes: StudentQuizScoreItemDto[];
  assignments: StudentAssignmentScoreItemDto[];
  pendingItems: StudentPendingItemDto[];
  provisionalAverage: number | null;
  isOfficial: false;
}

export interface StudentDashboardResponseDto {
  studentId: string;
  studentCode?: string;
  fullName: string;
  totalClasses: number;
  averageVideoPercent: number;
  totalPendingItems: number;
  overallProvisionalAverage: number | null;
  disclaimer: string;
  courses: StudentCourseDashboardItemDto[];
}

export interface ScoreDistributionBucketDto {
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
  chaptersUnlocked: number;
  totalChapters: number;
  quizScores: {
    quizId: string;
    title: string;
    bestScore: number | null;
  }[];
  assignmentScores: {
    assignmentId: string;
    title: string;
    score: number | null;
    isAbsent: boolean;
    isPublished: boolean;
    status: string;
  }[];
  pendingCount: number;
  provisionalAverage: number | null;
}

export interface ClassMonitorResponseDto {
  classInfo: ClassWithDetailsDto;
  totalStudents: number;
  averageVideoPercent: number;
  averageProvisionalScore: number | null;
  scoreDistribution: ScoreDistributionBucketDto[];
  students: LecturerStudentProgressDetailDto[];
}

export interface ClosureBlockerDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  itemType: 'QUIZ' | 'ASSIGNMENT';
  itemId: string;
  itemTitle: string;
  reason: string;
}

export interface GradebookColumnDto {
  id: string;
  type: 'QUIZ' | 'ASSIGNMENT';
  title: string;
}

export interface GradebookRowDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  email: string;
  videoPercent: number;
  scores: Record<string, number | 'Vắng' | null>;
  provisionalAverage: number | null;
}

export interface ClassClosurePreviewDto {
  classInfo: ClassWithDetailsDto;
  canClose: boolean;
  alreadyClosed: boolean;
  blockers: ClosureBlockerDto[];
  columns: GradebookColumnDto[];
  rows: GradebookRowDto[];
  disclaimer: string;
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
