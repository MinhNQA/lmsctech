import type {
  SaveQuizAnswerItemDto,
  SaveQuizAnswersRequestDto,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class SaveAnswerItemDto implements SaveQuizAnswerItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu mã câu hỏi.' })
  questionId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Thiếu mã đáp án.' })
  optionId!: string;
}

export class SaveAnswersDto implements SaveQuizAnswersRequestDto {
  @IsArray({ message: 'Danh sách câu trả lời phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => SaveAnswerItemDto)
  answers!: SaveAnswerItemDto[];

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
