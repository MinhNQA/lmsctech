import { IsOptional, IsString } from 'class-validator';

export class SubmitAssignmentDto {
  @IsOptional()
  @IsString({ message: 'Idempotency key phải là chuỗi ký tự.' })
  idempotencyKey?: string;
}
