import { type CreateCourseRequestDto, CourseStatus } from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateCourseDto implements CreateCourseRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã khóa học.' })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên khóa học.' })
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã môn học.' })
  subjectCode!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên môn học.' })
  subjectName!: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Số tín chỉ phải là số.' })
  @Min(1, { message: 'Số tín chỉ tối thiểu là 1.' })
  credits!: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CourseStatus, { message: 'Trạng thái khóa học không hợp lệ.' })
  status?: CourseStatus;
}
