import type { UpdateClassRequestDto } from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateClassDto implements UpdateClassRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên lớp học không được để trống.' })
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mã giảng viên không được để trống.' })
  lecturerId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Sĩ số tối đa phải là số nguyên.' })
  @Min(1, { message: 'Sĩ số tối đa phải lớn hơn hoặc bằng 1.' })
  maxStudents?: number;

  @IsOptional()
  @IsString()
  schedule?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
