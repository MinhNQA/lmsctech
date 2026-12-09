import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type AssignmentGradingBoardDto,
  type AssignmentListItemDto,
  MAX_SUBMISSION_BYTES,
  type PublicUser,
  type SubmissionEntity,
  UserRole,
} from '@lms/shared';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  AssignmentsService,
  type PublishGradesResultDto,
  type UploadedSubmissionFile,
} from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { GradeSubmissionDto } from './dto/grade-submission.dto';
import { PublishGradesDto } from './dto/publish-grades.dto';
import { SubmitAssignmentDto } from './dto/submit-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get('assignments')
  list(
    @CurrentUser() user: PublicUser,
    @Query('classId') classId?: string,
  ): Promise<AssignmentListItemDto[]> {
    return this.assignmentsService.list(user, classId);
  }

  @Get('assignments/:id')
  getById(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<AssignmentListItemDto> {
    return this.assignmentsService.getById(id, user);
  }

  @Post('assignments')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  create(
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() user: PublicUser,
  ): Promise<AssignmentListItemDto> {
    return this.assignmentsService.create(dto, user);
  }

  @Patch('assignments/:id')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() user: PublicUser,
  ): Promise<AssignmentListItemDto> {
    return this.assignmentsService.update(id, dto, user);
  }

  @Post('assignments/:id/submit')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_SUBMISSION_BYTES },
    }),
  )
  submit(
    @Param('id') id: string,
    @UploadedFile() file: UploadedSubmissionFile | undefined,
    @Body() body: SubmitAssignmentDto,
    @Headers('x-idempotency-key') headerIdempotencyKey: string | undefined,
    @CurrentUser() student: PublicUser,
  ): Promise<SubmissionEntity> {
    const idempotencyKey =
      body?.idempotencyKey?.trim() || headerIdempotencyKey?.trim() || undefined;
    return this.assignmentsService.submit(id, file, student, idempotencyKey);
  }

  @Get('assignments/:id/submissions')
  @Roles(UserRole.LECTURER, UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  getGradingBoard(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<AssignmentGradingBoardDto> {
    return this.assignmentsService.getGradingBoard(id, user);
  }

  @Patch('submissions/:id/grade')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  gradeBySubmissionId(
    @Param('id') id: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() lecturer: PublicUser,
    @Req() req: Request,
  ): Promise<SubmissionEntity> {
    return this.assignmentsService.gradeBySubmissionId(
      id,
      dto,
      lecturer,
      req.ip,
    );
  }

  @Post('assignments/:id/grade/:studentId')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  gradeForStudentPost(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() lecturer: PublicUser,
    @Req() req: Request,
  ): Promise<SubmissionEntity> {
    return this.assignmentsService.gradeForStudent(
      id,
      studentId,
      dto,
      lecturer,
      req.ip,
    );
  }

  @Patch('assignments/:id/grade/:studentId')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  gradeForStudentPatch(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser() lecturer: PublicUser,
    @Req() req: Request,
  ): Promise<SubmissionEntity> {
    return this.assignmentsService.gradeForStudent(
      id,
      studentId,
      dto,
      lecturer,
      req.ip,
    );
  }

  @Post('assignments/:id/publish-grades')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  publishGrades(
    @Param('id') id: string,
    @Body() dto: PublishGradesDto,
    @CurrentUser() lecturer: PublicUser,
  ): Promise<PublishGradesResultDto> {
    return this.assignmentsService.publishGrades(id, dto, lecturer);
  }
}
