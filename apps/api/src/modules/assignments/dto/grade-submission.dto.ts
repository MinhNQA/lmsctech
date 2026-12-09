import type { GradeSubmissionRequestDto } from '@lms/shared';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class GradeSubmissionDto implements GradeSubmissionRequestDto {
  @ValidateIf((o: GradeSubmissionDto) => o.score !== null && o.score !== undefined)
  @IsNumber({}, { message: 'Điểm số phải là số hợp lệ.' })
  score?: number | null;

  @IsOptional()
  @IsBoolean({ message: 'Trạng thái vắng phải là giá trị boolean.' })
  isAbsent?: boolean;

  @IsOptional()
  @IsString({ message: 'Nhận xét phải là chuỗi ký tự.' })
  comment?: string;

  @IsOptional()
  @IsString({ message: 'Lý do sửa điểm phải là chuỗi ký tự.' })
  reason?: string;

  @IsOptional()
  @IsBoolean({ message: 'Trạng thái công bố phải là giá trị boolean.' })
  publish?: boolean;
}
