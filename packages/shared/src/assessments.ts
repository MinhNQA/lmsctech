import {
  AssignmentEntity,
  QuizAttemptEntity,
  SubmissionEntity,
} from './entities';
import { AttemptStatus, ClassStatus, QuizStatus } from './enums';

export interface QuizOptionInputDto {
  id?: string;
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestionInputDto {
  id?: string;
  stem: string;
  options: QuizOptionInputDto[];
  explanation?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  topicTag?: string;
  subjectCode?: string;
}

export interface CreateQuizRequestDto {
  classId: string;
  chapterId: string;
  title: string;
  description?: string;
  durationMin: number;
  openAt: string;
  closeAt: string;
  maxAttempts?: number | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showAnswersPolicy?: 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER';
  questions: QuizQuestionInputDto[];
}

export interface UpdateQuizRequestDto {
  chapterId?: string;
  title?: string;
  description?: string;
  durationMin?: number;
  openAt?: string;
  closeAt?: string;
  maxAttempts?: number | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showAnswersPolicy?: 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER';
  questions?: QuizQuestionInputDto[];
  reason?: string;
}

export interface ImportQuizQuestionsRequestDto {
  rows: QuizQuestionInputDto[];
}

export interface ImportQuizQuestionsResultDto {
  validCount: number;
  errorCount: number;
  errors: { rowNumber: number; message: string }[];
  questions: QuizQuestionInputDto[];
}

export interface DuplicateQuizRequestDto {
  targetClassId: string;
  targetChapterId: string;
  title?: string;
}

export interface GrantExtraAttemptRequestDto {
  studentId: string;
  extraAttempts: number;
}

export interface UpdateQuizLockRequestDto {
  isLockedForClass?: boolean;
  lockedStudentIds?: string[];
  studentId?: string;
  locked?: boolean;
}

export interface QuizListItemDto {
  id: string;
  classId: string;
  chapterId: string;
  chapterTitle: string;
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
  isLockedForClass: boolean;
  lockedStudentIds?: string[];
  isLockedForCurrentStudent?: boolean;
  lockReason?: string | null;
  questionCount: number;
  attemptCountTotal: number;
  attemptsUsed?: number;
  allowedAttempts?: number | null;
  bestScore?: number | null;
  scorePercent?: number | null;
  passed?: boolean;
  activeAttemptId?: string | null;
  chapterVideoPercent?: number;
  videoGateUnlocked?: boolean;
  bypassedNoVideo?: boolean;
}

export interface SanitizedQuizOption {
  id: string;
  text: string;
}

export interface SanitizedQuizQuestion {
  id: string;
  stem: string;
  options: SanitizedQuizOption[];
}

export interface QuizAttemptRuntimeDto {
  attempt: QuizAttemptEntity;
  quizTitle: string;
  durationMin: number;
  serverNow: string;
  remainingSec: number;
  questions: SanitizedQuizQuestion[];
  resumed: boolean;
}

export interface SaveQuizAnswerItemDto {
  questionId: string;
  optionId: string;
}

export interface SaveQuizAnswersRequestDto {
  answers: SaveQuizAnswerItemDto[];
  idempotencyKey?: string;
}

export interface SaveQuizAnswersResponseDto {
  attemptId: string;
  savedAt: string;
  savedCount: number;
  status: AttemptStatus;
  remainingSec: number;
  serverNow: string;
  autoSubmitted?: boolean;
}

export interface SubmitQuizRequestDto {
  answers?: SaveQuizAnswerItemDto[];
  idempotencyKey?: string;
}

export interface QuizQuestionResultBreakdown {
  questionId: string;
  stem: string;
  options: SanitizedQuizOption[];
  selectedOptionId: string | null;
  correctOptionId: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface QuizAttemptResultDetailDto {
  attempt: QuizAttemptEntity;
  quizTitle: string;
  totalQuestions: number;
  correctCount: number;
  score: number;
  scorePercent: number;
  passed: boolean;
  bestScore: number;
  canViewAnswers: boolean;
  questionBreakdown?: QuizQuestionResultBreakdown[];
}

export interface StudentQuizResultsSummaryDto {
  quizId: string;
  quizTitle: string;
  classId: string;
  maxAttempts: number | null;
  allowedAttempts: number | null;
  attemptsUsed: number;
  bestScore: number | null;
  scorePercent: number | null;
  passed: boolean;
  isLockedForCurrentStudent?: boolean;
  lockReason?: string | null;
  canViewAnswers: boolean;
  attempts: QuizAttemptEntity[];
}

export interface CreateAssignmentRequestDto {
  classId: string;
  chapterId?: string;
  title: string;
  description: string;
  openAt: string;
  deadline: string;
}

export interface UpdateAssignmentRequestDto {
  title?: string;
  description?: string;
  chapterId?: string;
  openAt?: string;
  deadline?: string;
}

export interface AssignmentListItemDto extends AssignmentEntity {
  className: string;
  classCode: string;
  classStatus: ClassStatus;
  isPastDeadline: boolean;
  enrolledCount?: number;
  submittedCount?: number;
  gradedCount?: number;
  publishedCount?: number;
  mySubmission?: SubmissionEntity | null;
}

export interface GradeSubmissionRequestDto {
  score?: number | null;
  isAbsent?: boolean;
  comment?: string;
  reason?: string;
  publish?: boolean;
}

export interface PublishGradesRequestDto {
  submissionIds?: string[];
}

export interface ClassSubmissionRowDto {
  studentId: string;
  studentCode: string;
  fullName: string;
  email: string;
  submission: SubmissionEntity | null;
}

export interface AssignmentGradingBoardDto {
  assignment: AssignmentEntity;
  classStatus: ClassStatus;
  className: string;
  classCode: string;
  rows: ClassSubmissionRowDto[];
}
