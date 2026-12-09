import { type ReorderIdsRequestDto } from '@lms/shared';
import { ArrayNotEmpty, IsArray, IsString } from 'class-validator';

export class ReorderIdsDto implements ReorderIdsRequestDto {
  @IsArray({ message: 'Danh sách ID phải là mảng.' })
  @ArrayNotEmpty({ message: 'Danh sách ID không được rỗng.' })
  @IsString({ each: true, message: 'Mỗi ID phải là chuỗi.' })
  ids!: string[];
}
