import type { ResetUserPasswordRequestDto } from '@lms/shared';
import { IsNotEmpty, IsString } from 'class-validator';

export class ResetPasswordDto implements ResetUserPasswordRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu mới.' })
  newPassword!: string;
}
