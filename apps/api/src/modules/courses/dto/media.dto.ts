import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class AddLessonMediaDto {
  @IsOptional()
  @IsIn(['video', 'material'], {
    message: 'Loại học liệu phải là video hoặc material.',
  })
  kind?: 'video' | 'material';

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Thời lượng video phải là số.' })
  @Min(1, { message: 'Thời lượng video phải lớn hơn 0.' })
  durationSec?: number;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Dung lượng tệp phải là số.' })
  @Min(0, { message: 'Dung lượng tệp không được âm.' })
  sizeBytes?: number;
}
