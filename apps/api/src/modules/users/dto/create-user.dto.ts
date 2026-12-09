import {
  type CreateUserRequestDto,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateUserDto implements CreateUserRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên đăng nhập.' })
  username!: string;

  @IsEmail({}, { message: 'Định dạng email không hợp lệ.' })
  @IsNotEmpty({ message: 'Vui lòng nhập email.' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ và tên.' })
  fullName!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu.' })
  password!: string;

  @IsEnum(UserRole, { message: 'Vai trò người dùng không hợp lệ.' })
  role!: UserRole;

  @IsOptional()
  @IsString()
  studentCode?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsEnum(UserStatus, { message: 'Trạng thái tài khoản không hợp lệ.' })
  status?: UserStatus;
}
