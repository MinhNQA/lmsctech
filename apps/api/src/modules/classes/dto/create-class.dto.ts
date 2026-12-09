import type { CreateClassRequestDto } from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateClassDto implements CreateClassRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã lớp học.' })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên lớp học.' })
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn khóa học.' })
  courseId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập học kỳ.' })
  termCode!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn giảng viên.' })
  lecturerId!: string;

  @Type(() => Number)
  @IsInt({ message: 'Sĩ số tối đa phải là số nguyên.' })
  @Min(1, { message: 'Sĩ số tối đa phải lớn hơn hoặc bằng 1.' })
  maxStudents!: number;

  @IsOptional()
  @IsString()
  schedule?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
