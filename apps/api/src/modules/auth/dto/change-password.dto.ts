import type { ChangePasswordRequestDto } from '@lms/shared';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ChangePasswordDto implements ChangePasswordRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu hiện tại.' })
  currentPassword!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu mới.' })
  newPassword!: string;

  @IsOptional()
  @IsString()
  confirmPassword?: string;
}
