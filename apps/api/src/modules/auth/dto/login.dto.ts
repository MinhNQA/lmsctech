import type { LoginRequestDto } from '@lms/shared';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto implements LoginRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên đăng nhập hoặc mã sinh viên.' })
  username!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu.' })
  password!: string;
}
