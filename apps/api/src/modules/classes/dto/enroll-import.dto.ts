import type {
  EnrollImportRequestDto,
  EnrollImportRowDto as SharedEnrollImportRowDto,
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

export class EnrollImportRowItemDto implements SharedEnrollImportRowDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  rowNumber?: number;

  @IsOptional()
  @IsString()
  studentCode!: string;
}

export class EnrollImportDto implements EnrollImportRequestDto {
  @IsArray({ message: 'Danh sách dòng import phải là mảng.' })
  @ValidateNested({ each: true })
  @Type(() => EnrollImportRowItemDto)
  rows!: EnrollImportRowItemDto[];

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
