import type { PublishGradesRequestDto } from '@lms/shared';
import { IsArray, IsOptional, IsString } from 'class-validator';

export class PublishGradesDto implements PublishGradesRequestDto {
  @IsOptional()
  @IsArray({ message: 'Danh sách bài nộp phải là mảng.' })
  @IsString({ each: true, message: 'Mã bài nộp không hợp lệ.' })
  submissionIds?: string[];
}
