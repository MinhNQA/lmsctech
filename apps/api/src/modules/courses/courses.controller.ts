import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type CourseEntity,
  CourseStatus,
  MAX_CLASS_SUPPLEMENT_BYTES,
  type PublicUser,
  UserRole,
} from '@lms/shared';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  CoursesService,
  type UploadedFilePayload,
} from './courses.service';
import { CreateChapterDto, UpdateChapterDto } from './dto/chapter.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { CreateLessonDto, UpdateLessonDto } from './dto/lesson.dto';
import { AddLessonMediaDto } from './dto/media.dto';
import { ReorderIdsDto } from './dto/reorder.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

function isConfirmed(confirm?: string): boolean {
  return confirm === 'true' || confirm === '1';
}

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get('courses')
  list(
    @Query('search') search?: string,
    @Query('status') status?: CourseStatus,
  ): Promise<CourseEntity[]> {
    return this.coursesService.list(search, status);
  }

  @Get('courses/:id')
  getById(@Param('id') id: string): Promise<CourseEntity> {
    return this.coursesService.getById(id);
  }

  @Post('courses')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  create(@Body() dto: CreateCourseDto): Promise<CourseEntity> {
    return this.coursesService.create(dto);
  }

  @Patch('courses/:id')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCourseDto,
  ): Promise<CourseEntity> {
    return this.coursesService.update(id, dto);
  }

  @Delete('courses/:id')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  remove(
    @Param('id') id: string,
    @Query('confirm') confirm?: string,
  ): Promise<{ deleted: true }> {
    return this.coursesService.remove(id, isConfirmed(confirm));
  }

  @Post('courses/:id/chapters')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  addChapter(
    @Param('id') id: string,
    @Body() dto: CreateChapterDto,
  ): Promise<CourseEntity> {
    return this.coursesService.addChapter(id, dto);
  }

  @Patch('courses/:id/chapters/reorder')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  reorderChapters(
    @Param('id') id: string,
    @Body() dto: ReorderIdsDto,
  ): Promise<CourseEntity> {
    return this.coursesService.reorderChapters(id, dto.ids);
  }

  @Patch('courses/:id/chapters/:chapterId')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  updateChapter(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Body() dto: UpdateChapterDto,
  ): Promise<CourseEntity> {
    return this.coursesService.updateChapter(id, chapterId, dto);
  }

  @Delete('courses/:id/chapters/:chapterId')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  removeChapter(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Query('confirm') confirm?: string,
  ): Promise<CourseEntity> {
    return this.coursesService.removeChapter(
      id,
      chapterId,
      isConfirmed(confirm),
    );
  }

  @Post('courses/:id/chapters/:chapterId/lessons')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  addLesson(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Body() dto: CreateLessonDto,
  ): Promise<CourseEntity> {
    return this.coursesService.addLesson(id, chapterId, dto);
  }

  @Patch('courses/:id/chapters/:chapterId/lessons/reorder')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  reorderLessons(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Body() dto: ReorderIdsDto,
  ): Promise<CourseEntity> {
    return this.coursesService.reorderLessons(id, chapterId, dto.ids);
  }

  @Patch('courses/:id/chapters/:chapterId/lessons/:lessonId')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  updateLesson(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateLessonDto,
  ): Promise<CourseEntity> {
    return this.coursesService.updateLesson(id, chapterId, lessonId, dto);
  }

  @Delete('courses/:id/chapters/:chapterId/lessons/:lessonId')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  removeLesson(
    @Param('id') id: string,
    @Param('chapterId') chapterId: string,
    @Param('lessonId') lessonId: string,
    @Query('confirm') confirm?: string,
  ): Promise<CourseEntity> {
    return this.coursesService.removeLesson(
      id,
      chapterId,
      lessonId,
      isConfirmed(confirm),
    );
  }

  @Post('lessons/:lessonId/media')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_CLASS_SUPPLEMENT_BYTES },
    }),
  )
  addLessonMedia(
    @Param('lessonId') lessonId: string,
    @Body() body: AddLessonMediaDto,
    @UploadedFile() file: UploadedFilePayload | undefined,
    @CurrentUser() actor: PublicUser,
  ): Promise<CourseEntity> {
    return this.coursesService.addLessonMedia(lessonId, body, file, actor.id);
  }

  @Delete('lessons/:lessonId/media/:mediaId')
  @Roles(UserRole.CONTENT_MANAGER, UserRole.ADMIN)
  removeLessonMedia(
    @Param('lessonId') lessonId: string,
    @Param('mediaId') mediaId: string,
    @Query('confirm') confirm?: string,
  ): Promise<CourseEntity> {
    return this.coursesService.removeLessonMedia(
      lessonId,
      mediaId,
      isConfirmed(confirm),
    );
  }

  @Post('courses/:courseId/materials/:materialId/download')
  @HttpCode(HttpStatus.OK)
  recordMaterialDownload(
    @Param('courseId') courseId: string,
    @Param('materialId') materialId: string,
  ): Promise<{ url: string; downloadCount: number }> {
    return this.coursesService.recordMaterialDownload(courseId, materialId);
  }
}
