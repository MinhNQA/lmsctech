import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  type ClassClosurePreviewDto,
  type ClassMonitorResponseDto,
  type PublicUser,
  type StudentDashboardResponseDto,
  UserRole,
} from '@lms/shared';
import type { Request, Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AnalyticsService } from './analytics.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('analytics/student/me')
  @Roles(UserRole.STUDENT)
  getStudentDashboard(
    @CurrentUser() user: PublicUser,
  ): Promise<StudentDashboardResponseDto> {
    return this.analyticsService.getStudentDashboard(user);
  }

  @Get('analytics/student/dashboard')
  @Roles(UserRole.STUDENT)
  getStudentDashboardAlias(
    @CurrentUser() user: PublicUser,
  ): Promise<StudentDashboardResponseDto> {
    return this.analyticsService.getStudentDashboard(user);
  }

  @Get('analytics/classes/:classId')
  @Roles(UserRole.LECTURER, UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  getClassMonitor(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassMonitorResponseDto> {
    return this.analyticsService.getClassMonitor(classId, user);
  }

  @Get('analytics/classes/:classId/monitor')
  @Roles(UserRole.LECTURER, UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  getClassMonitorAlias(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassMonitorResponseDto> {
    return this.analyticsService.getClassMonitor(classId, user);
  }

  @Get('classes/:classId/closure-check')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.LECTURER, UserRole.ADMIN)
  getClosurePreview(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassClosurePreviewDto> {
    return this.analyticsService.getClosurePreview(classId, user);
  }

  @Get('classes/:classId/closure-preview')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.LECTURER, UserRole.ADMIN)
  getClosurePreviewAlias(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassClosurePreviewDto> {
    return this.analyticsService.getClosurePreview(classId, user);
  }

  @Post('classes/:classId/close')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  closeClass(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
    @Req() req: Request,
  ): Promise<ClassClosurePreviewDto> {
    return this.analyticsService.closeClass(classId, user, req.ip);
  }

  @Get('classes/:classId/grades/export')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.LECTURER, UserRole.ADMIN)
  async exportGradebook(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { buffer, filename } = await this.analyticsService.exportGradebookExcel(
      classId,
      user,
    );
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    });
    return new StreamableFile(buffer);
  }
}
