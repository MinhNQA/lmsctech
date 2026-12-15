import { ClassPostType, type UpdateClassPostRequestDto } from '@lms/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

function parseOptionalBoolean(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') {
      return true;
    }
    if (normalized === 'false' || normalized === '0') {
      return false;
    }
  }
  return value;
}

export class UpdateClassPostDto implements UpdateClassPostRequestDto {
  @IsOptional()
  @IsEnum(ClassPostType, { message: 'Loại bài đăng không hợp lệ.' })
  type?: ClassPostType;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề bài đăng không được để trống.' })
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nội dung bài đăng không được để trống.' })
  content?: string;

  @IsOptional()
  @IsString()
  deadline?: string | null;

  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean({ message: 'isPinned phải là giá trị boolean.' })
  isPinned?: boolean;
}
