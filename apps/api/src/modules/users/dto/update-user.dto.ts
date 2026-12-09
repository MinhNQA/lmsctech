import {
  type UpdateUserRequestDto,
  UserRole,
  UserStatus,
} from '@lms/shared';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateUserDto implements UpdateUserRequestDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Định dạng email không hợp lệ.' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Vai trò người dùng không hợp lệ.' })
  role?: UserRole;

  @IsOptional()
  @IsString()
  studentCode?: string;

  @IsOptional()
  @IsEnum(UserStatus, { message: 'Trạng thái tài khoản không hợp lệ.' })
  status?: UserStatus;

  @IsOptional()
  @IsBoolean()
  unlock?: boolean;
}
