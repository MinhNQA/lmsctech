import type { UpdateQuizRequestDto } from '@lms/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { QuizQuestionDto } from './create-quiz.dto';

export class UpdateQuizDto implements UpdateQuizRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mã chương không được để trống.' })
  chapterId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề Quiz không được để trống.' })
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thời gian làm bài phải là số nguyên (phút).' })
  @Min(1, { message: 'Thời gian làm bài tối thiểu là 1 phút.' })
  durationMin?: number;

  @IsOptional()
  @IsDateString({}, { message: 'Thời gian mở Quiz không hợp lệ.' })
  openAt?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Thời gian đóng Quiz không hợp lệ.' })
  closeAt?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined || value === ''
      ? value
      : Number(value),
  )
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt({ message: 'Số lượt làm bài tối đa phải là số nguyên hoặc null.' })
  @Min(1, { message: 'Số lượt làm bài tối đa phải lớn hơn hoặc bằng 1.' })
  maxAttempts?: number | null;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsIn(['AFTER_CLOSE', 'AFTER_SUBMIT', 'NEVER'], {
    message: 'Chính sách hiển thị đáp án không hợp lệ.',
  })
  showAnswersPolicy?: 'AFTER_CLOSE' | 'AFTER_SUBMIT' | 'NEVER';

  @IsOptional()
  @IsArray({ message: 'Danh sách câu hỏi phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => QuizQuestionDto)
  questions?: QuizQuestionDto[];

  @IsOptional()
  @IsString()
  reason?: string;
}
