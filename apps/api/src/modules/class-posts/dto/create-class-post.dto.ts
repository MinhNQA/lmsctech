import { ClassPostType, type ClassPostExternalLinkDto, type CreateClassPostRequestDto } from '@lms/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class ExternalLinkDto implements ClassPostExternalLinkDto {
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề liên kết không được để trống.' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'URL liên kết không được để trống.' })
  url!: string;
}

function parseBooleanInput(value: unknown): unknown {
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

export class CreateClassPostDto implements CreateClassPostRequestDto {
  @IsEnum(ClassPostType, { message: 'Loại bài đăng không hợp lệ.' })
  type!: ClassPostType;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tiêu đề bài đăng.' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung bài đăng.' })
  content!: string;

  @IsOptional()
  @IsString()
  deadline?: string | null;

  @IsOptional()
  @Transform(({ value }) => parseBooleanInput(value))
  @IsBoolean({ message: 'isPinned phải là giá trị boolean.' })
  isPinned?: boolean;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }
    return value;
  })
  @IsArray({ message: 'externalLinks phải là một mảng.' })
  @ValidateNested({ each: true })
  @Type(() => ExternalLinkDto)
  externalLinks?: ExternalLinkDto[];
}
