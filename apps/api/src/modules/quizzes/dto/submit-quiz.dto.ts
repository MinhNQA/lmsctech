import type { SubmitQuizRequestDto } from '@lms/shared';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import { SaveAnswerItemDto } from './save-answers.dto';

export class SubmitQuizDto implements SubmitQuizRequestDto {
  @IsOptional()
  @IsArray({ message: 'Danh sách câu trả lời phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => SaveAnswerItemDto)
  answers?: SaveAnswerItemDto[];

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
