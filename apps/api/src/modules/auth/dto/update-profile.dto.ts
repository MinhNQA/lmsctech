import type { UpdateProfileRequestDto } from '@lms/shared';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class UpdateProfileDto implements UpdateProfileRequestDto {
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
}
