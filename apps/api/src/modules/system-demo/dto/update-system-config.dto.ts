import { RuntimeMode } from '@lms/shared';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class UpdateSystemConfigDto {
  @IsOptional()
  @IsBoolean({ message: 'dbEnabled phải là kiểu boolean.' })
  dbEnabled?: boolean;

  @IsOptional()
  @IsEnum(RuntimeMode, { message: 'runtimeMode không hợp lệ.' })
  runtimeMode?: RuntimeMode;

  @IsOptional()
  @IsString({ message: 'mongoUri phải là chuỗi.' })
  mongoUri?: string;
}
