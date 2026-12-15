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
  type ClassEnrollmentItemDto,
  type ClassMaterialQuotaDto,
  ClassStatus,
  type ClassWithDetailsDto,
  type EnrollImportResultDto,
  type LecturerOptionDto,
  MAX_CLASS_SUPPLEMENT_BYTES,
  type PublicUser,
  UserRole,
} from '@lms/shared';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { EnrollImportDto } from './dto/enroll-import.dto';
import { EnrollStudentDto } from './dto/enroll-student.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { UploadMaterialDto } from './dto/upload-material.dto';

@Controller('classes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get('lookup/lecturers')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  listLecturers(): Promise<LecturerOptionDto[]> {
    return this.classesService.listLecturers();
  }

  @Get('lookup/years')
  listAvailableYears(@CurrentUser() user: PublicUser): Promise<number[]> {
    return this.classesService.listAvailableYears(user);
  }

  @Get()
  list(
    @CurrentUser() user: PublicUser,
    @Query('search') search?: string,
    @Query('termCode') termCode?: string,
    @Query('status') status?: ClassStatus,
    @Query('year') year?: string,
  ): Promise<ClassWithDetailsDto[]> {
    const trimmedYear = year?.trim();
    const numericYear = trimmedYear ? Number(trimmedYear) : NaN;
    const parsedYear =
      trimmedYear && Number.isInteger(numericYear) ? numericYear : undefined;
    return this.classesService.list(user, search, termCode, status, parsedYear);
  }

  @Get(':id')
  getById(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassWithDetailsDto> {
    return this.classesService.getById(id, user);
  }

  @Post()
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  create(@Body() dto: CreateClassDto): Promise<ClassWithDetailsDto> {
    return this.classesService.create(dto);
  }

  @Patch(':id')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
  ): Promise<ClassWithDetailsDto> {
    return this.classesService.update(id, dto);
  }

  @Get(':id/enrollments')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.LECTURER, UserRole.ADMIN)
  listEnrollments(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassEnrollmentItemDto[]> {
    return this.classesService.listEnrollments(id, user);
  }

  @Post(':id/enrollments')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  enrollStudent(
    @Param('id') id: string,
    @Body() dto: EnrollStudentDto,
  ): Promise<ClassEnrollmentItemDto> {
    return this.classesService.enrollStudent(id, dto);
  }

  @Delete(':id/enrollments/:studentId')
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  removeEnrollment(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
  ): Promise<{ removed: true }> {
    return this.classesService.removeEnrollment(id, studentId);
  }

  @Post(':id/enroll-import')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ACADEMIC_STAFF, UserRole.ADMIN)
  enrollImport(
    @Param('id') id: string,
    @Body() dto: EnrollImportDto,
  ): Promise<EnrollImportResultDto> {
    return this.classesService.enrollImport(id, dto);
  }

  @Get(':id/materials')
  getMaterials(
    @Param('id') id: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    return this.classesService.getMaterials(id, user);
  }

  @Post(':id/materials')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_CLASS_SUPPLEMENT_BYTES },
    }),
  )
  uploadMaterial(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: UploadMaterialDto,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    return this.classesService.uploadMaterial(
      id,
      file,
      body?.title,
      body?.chapterId,
      user,
    );
  }

  @Delete(':id/materials/:materialId')
  @Roles(UserRole.LECTURER, UserRole.ADMIN)
  deleteMaterial(
    @Param('id') id: string,
    @Param('materialId') materialId: string,
    @CurrentUser() user: PublicUser,
  ): Promise<ClassMaterialQuotaDto> {
    return this.classesService.deleteMaterial(id, materialId, user);
  }
}
