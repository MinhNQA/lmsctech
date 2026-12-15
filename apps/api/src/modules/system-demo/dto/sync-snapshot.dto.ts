import type {
  AssignmentEntity,
  AuditLogEntity,
  ClassEntity,
  ClassPostEntity,
  CourseEntity,
  DemoSnapshotCollections,
  DemoSnapshotPayload,
  EnrollmentEntity,
  QuizAttemptEntity,
  QuizEntity,
  SubmissionEntity,
  UserEntity,
  VideoProgressEntity,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class DemoSnapshotCollectionsDto implements DemoSnapshotCollections {
  @IsArray({ message: 'users phải là mảng.' })
  users!: UserEntity[];

  @IsArray({ message: 'courses phải là mảng.' })
  courses!: CourseEntity[];

  @IsArray({ message: 'classes phải là mảng.' })
  classes!: ClassEntity[];

  @IsArray({ message: 'enrollments phải là mảng.' })
  enrollments!: EnrollmentEntity[];

  @IsArray({ message: 'video_progress phải là mảng.' })
  video_progress!: VideoProgressEntity[];

  @IsArray({ message: 'quizzes phải là mảng.' })
  quizzes!: QuizEntity[];

  @IsArray({ message: 'quiz_attempts phải là mảng.' })
  quiz_attempts!: QuizAttemptEntity[];

  @IsArray({ message: 'assignments phải là mảng.' })
  assignments!: AssignmentEntity[];

  @IsArray({ message: 'submissions phải là mảng.' })
  submissions!: SubmissionEntity[];

  @IsOptional()
  @IsArray({ message: 'class_posts phải là mảng.' })
  class_posts?: ClassPostEntity[];

  @IsArray({ message: 'audit_logs phải là mảng.' })
  audit_logs!: AuditLogEntity[];
}

export class SyncSnapshotDto implements DemoSnapshotPayload {
  @IsNumber({}, { message: 'stateVersion phải là số.' })
  stateVersion!: number;

  @IsString({ message: 'exportedAt phải là chuỗi ISO.' })
  exportedAt!: string;

  @IsObject({ message: 'collections phải là đối tượng.' })
  @ValidateNested()
  @Type(() => DemoSnapshotCollectionsDto)
  collections!: DemoSnapshotCollectionsDto;
}
