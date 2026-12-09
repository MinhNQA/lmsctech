import { IsOptional, IsString } from 'class-validator';

export class UploadMaterialDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  chapterId?: string;
}
