import { AuditAction, type AuditLogsQueryDto } from '@lms/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class ListAuditLogsDto implements AuditLogsQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString({}, { message: 'Thời gian bắt đầu (from) không hợp lệ.' })
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString({}, { message: 'Thời gian kết thúc (to) không hợp lệ.' })
  to?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  actorId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsEnum(AuditAction, { message: 'Hành động lọc không hợp lệ.' })
  action?: AuditAction;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  targetType?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
