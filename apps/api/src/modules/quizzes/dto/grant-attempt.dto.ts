import type { GrantExtraAttemptRequestDto } from '@lms/shared';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

export class GrantAttemptDto implements GrantExtraAttemptRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn sinh viên.' })
  studentId!: string;

  @Type(() => Number)
  @IsInt({ message: 'Số lượt cộng thêm phải là số nguyên.' })
  @Min(1, { message: 'Số lượt cộng thêm phải lớn hơn hoặc bằng 1.' })
  extraAttempts!: number;
}
