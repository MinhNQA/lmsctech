import type { EnrollStudentRequestDto } from '@lms/shared';
import { IsOptional, IsString } from 'class-validator';

export class EnrollStudentDto implements EnrollStudentRequestDto {
  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  studentCode?: string;
}
