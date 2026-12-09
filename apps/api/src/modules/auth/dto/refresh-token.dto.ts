import type { RefreshTokenRequestDto } from '@lms/shared';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto implements RefreshTokenRequestDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu refresh token.' })
  refreshToken!: string;
}
