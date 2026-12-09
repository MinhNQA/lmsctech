import { CourseStatus, type UpdateCourseRequestDto } from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateCourseDto implements UpdateCourseRequestDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên khóa học không được rỗng.' })
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mã môn học không được rỗng.' })
  subjectCode?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên môn học không được rỗng.' })
  subjectName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Số tín chỉ phải là số.' })
  @Min(1, { message: 'Số tín chỉ tối thiểu là 1.' })
  credits?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CourseStatus, { message: 'Trạng thái khóa học không hợp lệ.' })
  status?: CourseStatus;
}
