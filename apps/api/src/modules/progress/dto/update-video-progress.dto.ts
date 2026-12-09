import {
  type UpdateVideoProgressRequestDto,
  type WatchedInterval,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateVideoProgressDto implements UpdateVideoProgressRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu classId.' })
  classId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Thiếu courseId.' })
  courseId!: string;

  @IsString()
  @IsNotEmpty({ message: 'Thiếu chapterId.' })
  chapterId!: string;

  @IsArray({ message: 'Danh sách khoảng thời gian xem phải là mảng.' })
  @IsArray({
    each: true,
    message: 'Mỗi khoảng thời gian xem phải là cặp [start, end].',
  })
  intervals!: WatchedInterval[];

  @Type(() => Number)
  @IsNumber({}, { message: 'Vị trí xem cuối phải là số.' })
  @Min(0, { message: 'Vị trí xem cuối không được âm.' })
  lastPositionSec!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Thời lượng video phải là số.' })
  @Min(0, { message: 'Thời lượng video không được âm.' })
  durationSec?: number;
}
