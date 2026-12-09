import {
  type CreateLessonRequestDto,
  type UpdateLessonRequestDto,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateLessonDto implements CreateLessonRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên bài học.' })
  title!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thứ tự bài học phải là số nguyên.' })
  @Min(1, { message: 'Thứ tự bài học tối thiểu là 1.' })
  order?: number;
}

export class UpdateLessonDto implements UpdateLessonRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên bài học không được rỗng.' })
  title?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thứ tự bài học phải là số nguyên.' })
  @Min(1, { message: 'Thứ tự bài học tối thiểu là 1.' })
  order?: number;
}
