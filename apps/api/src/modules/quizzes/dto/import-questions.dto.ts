import type {
  ImportQuizQuestionsRequestDto,
  QuizOptionInputDto,
  QuizQuestionInputDto,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class ImportQuizOptionRowDto implements QuizOptionInputDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  text!: string;

  @IsOptional()
  @IsBoolean()
  isCorrect!: boolean;
}

export class ImportQuizQuestionRowDto implements QuizQuestionInputDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  stem!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportQuizOptionRowDto)
  options!: ImportQuizOptionRowDto[];

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';

  @IsOptional()
  @IsString()
  topicTag?: string;

  @IsOptional()
  @IsString()
  subjectCode?: string;
}

export class ImportQuestionsDto implements ImportQuizQuestionsRequestDto {
  @IsArray({ message: 'Danh sách câu hỏi import phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => ImportQuizQuestionRowDto)
  rows!: ImportQuizQuestionRowDto[];
}
