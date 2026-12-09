import type { UpdateAssignmentRequestDto } from '@lms/shared';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateAssignmentDto implements UpdateAssignmentRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề bài tập không được để trống.' })
  title?: string;

  @IsOptional()
  @IsString({ message: 'Mô tả bài tập phải là chuỗi ký tự.' })
  description?: string;

  @IsOptional()
  @IsString()
  chapterId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Thời gian mở bài không hợp lệ.' })
  openAt?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Hạn nộp bài không hợp lệ.' })
  deadline?: string;
}
