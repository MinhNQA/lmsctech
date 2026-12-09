import type { CreateAssignmentRequestDto } from '@lms/shared';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateAssignmentDto implements CreateAssignmentRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn lớp học.' })
  classId!: string;

  @IsOptional()
  @IsString()
  chapterId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tiêu đề bài tập.' })
  title!: string;

  @IsString({ message: 'Mô tả bài tập phải là chuỗi ký tự.' })
  description!: string;

  @IsDateString({}, { message: 'Thời gian mở bài không hợp lệ.' })
  openAt!: string;

  @IsDateString({}, { message: 'Hạn nộp bài không hợp lệ.' })
  deadline!: string;
}
