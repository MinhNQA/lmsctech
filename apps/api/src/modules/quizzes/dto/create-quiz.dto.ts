import type {
  CreateQuizRequestDto,
  QuizOptionInputDto,
  QuizQuestionInputDto,
} from '@lms/shared';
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

export class QuizOptionDto implements QuizOptionInputDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung đáp án.' })
  text!: string;

  @IsBoolean({ message: 'Trạng thái đáp án đúng phải là boolean.' })
  isCorrect!: boolean;
}

export class QuizQuestionDto implements QuizQuestionInputDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung câu hỏi.' })
  stem!: string;

  @IsArray({ message: 'Danh sách đáp án phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => QuizOptionDto)
  options!: QuizOptionDto[];

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'], {
    message: 'Độ khó câu hỏi phải là EASY, MEDIUM hoặc HARD.',
  })
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  topicTag?: string;

  @IsOptional()
  @IsString()
  subjectCode?: string;

  @IsOptional()
  @IsString()
  bankQuestionId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  version?: number;
}

export class CreateQuizDto implements CreateQuizRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn lớp học.' })
  classId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn chương học.' })
  chapterId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tiêu đề Quiz.' })
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Type(() => Number)
  @IsInt({ message: 'Thời gian làm bài phải là số nguyên (phút).' })
  @Min(1, { message: 'Thời gian làm bài tối thiểu là 1 phút.' })
  durationMin!: number;

  @IsDateString({}, { message: 'Thời gian mở Quiz không hợp lệ.' })
  openAt!: string;

  @IsDateString({}, { message: 'Thời gian đóng Quiz không hợp lệ.' })
  closeAt!: string;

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

  @IsArray({ message: 'Danh sách câu hỏi phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => QuizQuestionDto)
  questions!: QuizQuestionDto[];
}
