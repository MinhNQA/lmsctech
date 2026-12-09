import type { DuplicateQuizRequestDto } from '@lms/shared';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class DuplicateQuizDto implements DuplicateQuizRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn lớp học đích.' })
  targetClassId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn chương học đích.' })
  targetChapterId!: string;

  @IsOptional()
  @IsString()
  title?: string;
}
