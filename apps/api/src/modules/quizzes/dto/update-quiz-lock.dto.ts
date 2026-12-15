import type { UpdateQuizLockRequestDto } from '@lms/shared';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateQuizLockDto implements UpdateQuizLockRequestDto {
  @IsOptional()
  @IsBoolean()
  isLockedForClass?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  lockedStudentIds?: string[];

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsBoolean()
  locked?: boolean;
}
