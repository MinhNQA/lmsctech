import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type ClassLearningViewDto,
  type PublicUser,
  type StudentClassProgressRowDto,
  type StudentCourseProgressSummaryDto,
  type UpdateVideoProgressResponseDto,
  UserRole,
} from '@lms/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdateVideoProgressDto } from './dto/update-video-progress.dto';
import { ProgressService } from './progress.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Post('videos/:videoId/progress')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  recordVideoProgress(
    @Param('videoId') videoId: string,
    @Body() dto: UpdateVideoProgressDto,
    @CurrentUser() student: PublicUser,
  ): Promise<UpdateVideoProgressResponseDto> {
    return this.progressService.recordVideoProgress(videoId, dto, student);
  }

  @Get('progress/me')
  @Roles(UserRole.STUDENT)
  getMyProgress(
    @CurrentUser() student: PublicUser,
  ): Promise<StudentCourseProgressSummaryDto[]> {
    return this.progressService.getMyProgress(student);
  }

  @Get('progress/classes/:classId/learning')
  getClassLearningView(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassLearningViewDto> {
    return this.progressService.getClassLearningView(classId, user);
  }

  @Get('classes/:classId/progress')
  @Roles(UserRole.LECTURER, UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  getClassStudentProgress(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<StudentClassProgressRowDto[]> {
    return this.progressService.getClassStudentProgress(classId, user);
  }
}
