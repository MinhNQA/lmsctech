import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  type ClassPostEntity,
  ClassPostType,
  MAX_SUBMISSION_BYTES,
  type PublicUser,
  UserRole,
} from '@lms/shared';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ClassPostsService } from './class-posts.service';
import { CreateClassPostDto } from './dto/create-class-post.dto';
import { UpdateClassPostDto } from './dto/update-class-post.dto';

@Controller('classes/:classId/posts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassPostsController {
  constructor(private readonly classPostsService: ClassPostsService) {}

  @Get()
  list(
    @Param('classId') classId: string,
    @CurrentUser() user: PublicUser,
    @Query('type') type?: ClassPostType,
  ): Promise<ClassPostEntity[]> {
    return this.classPostsService.list(classId, user, type);
  }

  @Post()
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  @UseInterceptors(
    FilesInterceptor('files', 5, {
      storage: memoryStorage(),
      limits: { fileSize: MAX_SUBMISSION_BYTES },
    }),
  )
  create(
    @Param('classId') classId: string,
    @Body() dto: CreateClassPostDto,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassPostEntity> {
    return this.classPostsService.create(classId, dto, files, user);
  }

  @Patch(':postId')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  update(
    @Param('classId') classId: string,
    @Param('postId') postId: string,
    @Body() dto: UpdateClassPostDto,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassPostEntity> {
    return this.classPostsService.update(classId, postId, dto, user);
  }

  @Delete(':postId')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  remove(
    @Param('classId') classId: string,
    @Param('postId') postId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<{ deleted: true }> {
    return this.classPostsService.remove(classId, postId, user);
  }
}
