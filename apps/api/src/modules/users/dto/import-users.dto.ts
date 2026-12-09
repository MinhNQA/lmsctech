import type {
  BulkImportUserRow,
  BulkImportUsersRequestDto,
} from '@lms/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class BulkImportUserRowDto implements BulkImportUserRow {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  rowNumber?: number;

  @IsOptional()
  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  email!: string;

  @IsOptional()
  @IsString()
  fullName!: string;

  @IsOptional()
  @IsString()
  role!: string;

  @IsOptional()
  @IsString()
  studentCode?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class ImportUsersDto implements BulkImportUsersRequestDto {
  @IsArray({ message: 'Danh sách dòng import phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => BulkImportUserRowDto)
  rows!: BulkImportUserRowDto[];

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
