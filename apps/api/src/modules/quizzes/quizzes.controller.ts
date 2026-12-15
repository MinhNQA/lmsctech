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
  UseGuards,
} from '@nestjs/common';
import {
  type ImportQuizQuestionsResultDto,
  type PublicUser,
  type QuizAttemptResultDetailDto,
  type QuizAttemptRuntimeDto,
  type QuizEntity,
  type QuizListItemDto,
  type SaveQuizAnswersResponseDto,
  type StudentQuizResultsSummaryDto,
  UserRole,
} from '@lms/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { DuplicateQuizDto } from './dto/duplicate-quiz.dto';
import { GrantAttemptDto } from './dto/grant-attempt.dto';
import { ImportQuestionsDto } from './dto/import-questions.dto';
import { SaveAnswersDto } from './dto/save-answers.dto';
import { SubmitQuizDto } from './dto/submit-quiz.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';
import { UpdateQuizLockDto } from './dto/update-quiz-lock.dto';
import { QuizzesService, type SanitizedQuizEntity } from './quizzes.service';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class QuizzesController {
  constructor(private readonly quizzesService: QuizzesService) {}

  @Get('quizzes')
  list(
    @CurrentUser() user: PublicUser,
    @Query('classId') classId?: string,
  ): Promise<QuizListItemDto[]> {
    return this.quizzesService.list(user, classId);
  }

  // Static route MUST be placed before parameterized GET/PATCH quizzes/:id
  @Post('quizzes/import')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  importQuestions(
    @Body() dto: ImportQuestionsDto,
  ): ImportQuizQuestionsResultDto {
    return this.quizzesService.importQuestions(dto);
  }

  @Get('quizzes/:id')
  @Roles(UserRole.LECTURER, UserRole.ADMIN, UserRole.STUDENT)
  getById(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity | SanitizedQuizEntity> {
    return this.quizzesService.getById(id, user);
  }

  @Post('quizzes')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  create(
    @Body() dto: CreateQuizDto,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity> {
    return this.quizzesService.create(dto, user);
  }

  @Patch('quizzes/:id')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuizDto,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity> {
    return this.quizzesService.update(id, dto, user);
  }

  @Patch('quizzes/:id/lock')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  updateLock(
    @Param('id') id: string,
    @Body() dto: UpdateQuizLockDto,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizListItemDto> {
    return this.quizzesService.updateLock(id, dto, user);
  }

  @Post('quizzes/:id/publish')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  publish(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity> {
    return this.quizzesService.publish(id, user);
  }

  @Post('quizzes/:id/duplicate')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  duplicate(
    @Param('id') id: string,
    @Body() dto: DuplicateQuizDto,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity> {
    return this.quizzesService.duplicate(id, dto, user);
  }

  @Post('quizzes/:id/grant-attempt')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  grantExtraAttempt(
    @Param('id') id: string,
    @Body() dto: GrantAttemptDto,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizEntity> {
    return this.quizzesService.grantExtraAttempt(id, dto, user);
  }

  @Post(['quizzes/:id/start', 'quizzes/:id/attempts/start'])
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  startAttempt(
    @Param('id') id: string,
    @CurrentUser() student: PublicUser,
  ): Promise<QuizAttemptRuntimeDto> {
    return this.quizzesService.startAttempt(id, student);
  }

  @Get(['quizzes/:id/results', 'quizzes/:id/results/me'])
  @Roles(UserRole.STUDENT)
  getStudentQuizResults(
    @Param('id') id: string,
    @CurrentUser() student: PublicUser,
  ): Promise<StudentQuizResultsSummaryDto> {
    return this.quizzesService.getStudentQuizResults(id, student);
  }

  @Get(['attempts/:attemptId/resume', 'quiz-attempts/:attemptId'])
  @Roles(UserRole.STUDENT)
  resumeAttempt(
    @Param('attemptId') attemptId: string,
    @CurrentUser() student: PublicUser,
  ): Promise<QuizAttemptRuntimeDto> {
    return this.quizzesService.resumeAttempt(attemptId, student);
  }

  @Patch(['attempts/:attemptId/answers', 'quiz-attempts/:attemptId/answers'])
  @Roles(UserRole.STUDENT)
  saveAnswers(
    @Param('attemptId') attemptId: string,
    @Body() dto: SaveAnswersDto,
    @CurrentUser() student: PublicUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<SaveQuizAnswersResponseDto> {
    return this.quizzesService.saveAnswers(
      attemptId,
      dto,
      student,
      idempotencyKey,
    );
  }

  @Post(['attempts/:attemptId/submit', 'quiz-attempts/:attemptId/submit'])
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.STUDENT)
  submitAttempt(
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitQuizDto,
    @CurrentUser() student: PublicUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<QuizAttemptResultDetailDto> {
    return this.quizzesService.submitAttempt(
      attemptId,
      dto,
      student,
      idempotencyKey,
    );
  }

  @Get(['attempts/:attemptId/result', 'quiz-attempts/:attemptId/result'])
  @Roles(UserRole.STUDENT, UserRole.LECTURER, UserRole.ADMIN)
  getAttemptResult(
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<QuizAttemptResultDetailDto> {
    return this.quizzesService.getAttemptResult(attemptId, user);
  }
}
