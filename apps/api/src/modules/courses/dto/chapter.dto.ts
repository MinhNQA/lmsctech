import {
  type CreateChapterRequestDto,
  type UpdateChapterRequestDto,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateChapterDto implements CreateChapterRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên chương.' })
  title!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thứ tự chương phải là số nguyên.' })
  @Min(1, { message: 'Thứ tự chương tối thiểu là 1.' })
  order?: number;
}

export class UpdateChapterDto implements UpdateChapterRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên chương không được rỗng.' })
  title?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Thứ tự chương phải là số nguyên.' })
  @Min(1, { message: 'Thứ tự chương tối thiểu là 1.' })
  order?: number;
}
