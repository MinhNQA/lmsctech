import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type ChapterEntity,
  type CourseEntity,
  CourseStatus,
  type CreateChapterRequestDto,
  type CreateCourseRequestDto,
  type CreateLessonRequestDto,
  type LessonEntity,
  type MaterialItem,
  type UpdateChapterRequestDto,
  type UpdateCourseRequestDto,
  type UpdateLessonRequestDto,
  type VideoItem,
} from '@lms/shared';
import { randomUUID } from 'crypto';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { UploadsService } from '../../common/storage/uploads.service';
import { validateSupplementFile } from '../../common/utils/file-validation.util';
import { AddLessonMediaDto } from './dto/media.dto';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface SubtreeUsage {
  viewCount: number;
  downloadCount: number;
  materialUrls: string[];
}

@Injectable()
export class CoursesService {
  constructor(
    private readonly persistence: PersistenceRouterService,
    private readonly uploadsService: UploadsService,
  ) {}

  async list(search?: string, status?: CourseStatus): Promise<CourseEntity[]> {
    const all = await this.persistence.courses.findAll();
    const keyword = search?.trim().toLowerCase();

    const filtered = all.filter((course) => {
      if (status && course.status !== status) {
        return false;
      }
      if (keyword) {
        const haystack = [
          course.code,
          course.title,
          course.subjectCode,
          course.subjectName,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) {
          return false;
        }
      }
      return true;
    });

    return filtered.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.code.localeCompare(b.code);
    });
  }

  async getById(id: string): Promise<CourseEntity> {
    const course = await this.persistence.courses.findById(id);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học.',
      });
    }
    return course;
  }

  async create(dto: CreateCourseRequestDto): Promise<CourseEntity> {
    const code = dto.code.trim();
    const allCourses = await this.persistence.courses.findAll();
    const duplicate = allCourses.find(
      (c) => c.code.toLowerCase() === code.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException({
        code: 'COURSE_CODE_EXISTS',
        message: 'Mã khóa học đã tồn tại.',
      });
    }

    const now = new Date().toISOString();
    const course: CourseEntity = {
      id: `crs-${randomUUID()}`,
      code,
      title: dto.title.trim(),
      subjectCode: dto.subjectCode.trim(),
      subjectName: dto.subjectName.trim(),
      credits: Number(dto.credits),
      description: dto.description?.trim(),
      status: dto.status ?? CourseStatus.DRAFT,
      chapters: [],
      createdAt: now,
      updatedAt: now,
    };

    return this.persistence.courses.create(course);
  }

  async update(id: string, dto: UpdateCourseRequestDto): Promise<CourseEntity> {
    const course = await this.getById(id);
    const updated = await this.persistence.courses.updateById(course.id, {
      title: dto.title !== undefined ? dto.title.trim() : course.title,
      subjectCode:
        dto.subjectCode !== undefined
          ? dto.subjectCode.trim()
          : course.subjectCode,
      subjectName:
        dto.subjectName !== undefined
          ? dto.subjectName.trim()
          : course.subjectName,
      credits: dto.credits !== undefined ? Number(dto.credits) : course.credits,
      description:
        dto.description !== undefined
          ? dto.description.trim()
          : course.description,
      status: dto.status ?? course.status,
      updatedAt: new Date().toISOString(),
    });
    return updated ?? course;
  }

  async remove(id: string, confirm = false): Promise<{ deleted: true }> {
    const course = await this.getById(id);
    const usage = this.collectChaptersUsage(course.chapters);
    this.assertDeleteConfirmed(usage, confirm);

    await Promise.all(
      usage.materialUrls.map((url) => this.uploadsService.deleteByUrl(url)),
    );
    await this.persistence.courses.deleteById(course.id);
    return { deleted: true };
  }

  async addChapter(
    courseId: string,
    dto: CreateChapterRequestDto,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const nextOrder =
      dto.order ??
      (course.chapters.length > 0
        ? Math.max(...course.chapters.map((c) => c.order)) + 1
        : 1);

    const newChapter: ChapterEntity = {
      id: `chp-${randomUUID()}`,
      title: dto.title.trim(),
      order: nextOrder,
      lessons: [],
    };

    const chapters = [...course.chapters, newChapter].sort(
      (a, b) => a.order - b.order,
    );
    return this.saveChapters(course.id, chapters);
  }

  async updateChapter(
    courseId: string,
    chapterId: string,
    dto: UpdateChapterRequestDto,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const index = course.chapters.findIndex((c) => c.id === chapterId);
    if (index === -1) {
      throw new NotFoundException({
        code: 'CHAPTER_NOT_FOUND',
        message: 'Không tìm thấy chương học.',
      });
    }

    const chapters = course.chapters
      .map((ch) =>
        ch.id === chapterId
          ? {
              ...ch,
              title: dto.title !== undefined ? dto.title.trim() : ch.title,
              order: dto.order !== undefined ? dto.order : ch.order,
            }
          : ch,
      )
      .sort((a, b) => a.order - b.order);

    return this.saveChapters(course.id, chapters);
  }

  async removeChapter(
    courseId: string,
    chapterId: string,
    confirm = false,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const chapter = course.chapters.find((c) => c.id === chapterId);
    if (!chapter) {
      throw new NotFoundException({
        code: 'CHAPTER_NOT_FOUND',
        message: 'Không tìm thấy chương học.',
      });
    }

    const usage = this.collectChaptersUsage([chapter]);
    this.assertDeleteConfirmed(usage, confirm);

    await Promise.all(
      usage.materialUrls.map((url) => this.uploadsService.deleteByUrl(url)),
    );

    const chapters = course.chapters
      .filter((c) => c.id !== chapterId)
      .sort((a, b) => a.order - b.order)
      .map((c, idx) => ({ ...c, order: idx + 1 }));

    return this.saveChapters(course.id, chapters);
  }

  async reorderChapters(
    courseId: string,
    ids: string[],
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const byId = new Map(course.chapters.map((c) => [c.id, c]));

    if (
      ids.length !== course.chapters.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !byId.has(id))
    ) {
      throw new BadRequestException({
        code: 'INVALID_REORDER_IDS',
        message: 'Danh sách ID sắp xếp chương không hợp lệ.',
      });
    }

    const reordered = ids.map((id, idx) => ({
      ...byId.get(id)!,
      order: idx + 1,
    }));

    return this.saveChapters(course.id, reordered);
  }

  async addLesson(
    courseId: string,
    chapterId: string,
    dto: CreateLessonRequestDto,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const chapter = this.findChapterOrThrow(course, chapterId);

    const nextOrder =
      dto.order ??
      (chapter.lessons.length > 0
        ? Math.max(...chapter.lessons.map((l) => l.order)) + 1
        : 1);

    const newLesson: LessonEntity = {
      id: `les-${randomUUID()}`,
      title: dto.title.trim(),
      order: nextOrder,
      videos: [],
      materials: [],
    };

    const chapters = course.chapters.map((ch) =>
      ch.id === chapterId
        ? {
            ...ch,
            lessons: [...ch.lessons, newLesson].sort(
              (a, b) => a.order - b.order,
            ),
          }
        : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async updateLesson(
    courseId: string,
    chapterId: string,
    lessonId: string,
    dto: UpdateLessonRequestDto,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const chapter = this.findChapterOrThrow(course, chapterId);
    this.findLessonInChapterOrThrow(chapter, lessonId);

    const chapters = course.chapters.map((ch) =>
      ch.id === chapterId
        ? {
            ...ch,
            lessons: ch.lessons
              .map((les) =>
                les.id === lessonId
                  ? {
                      ...les,
                      title:
                        dto.title !== undefined ? dto.title.trim() : les.title,
                      order: dto.order !== undefined ? dto.order : les.order,
                    }
                  : les,
              )
              .sort((a, b) => a.order - b.order),
          }
        : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async removeLesson(
    courseId: string,
    chapterId: string,
    lessonId: string,
    confirm = false,
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const chapter = this.findChapterOrThrow(course, chapterId);
    const lesson = this.findLessonInChapterOrThrow(chapter, lessonId);

    const usage = this.collectLessonsUsage([lesson]);
    this.assertDeleteConfirmed(usage, confirm);

    await Promise.all(
      usage.materialUrls.map((url) => this.uploadsService.deleteByUrl(url)),
    );

    const chapters = course.chapters.map((ch) =>
      ch.id === chapterId
        ? {
            ...ch,
            lessons: ch.lessons
              .filter((l) => l.id !== lessonId)
              .sort((a, b) => a.order - b.order)
              .map((l, idx) => ({ ...l, order: idx + 1 })),
          }
        : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async reorderLessons(
    courseId: string,
    chapterId: string,
    ids: string[],
  ): Promise<CourseEntity> {
    const course = await this.getById(courseId);
    const chapter = this.findChapterOrThrow(course, chapterId);
    const byId = new Map(chapter.lessons.map((l) => [l.id, l]));

    if (
      ids.length !== chapter.lessons.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !byId.has(id))
    ) {
      throw new BadRequestException({
        code: 'INVALID_REORDER_IDS',
        message: 'Danh sách ID sắp xếp bài học không hợp lệ.',
      });
    }

    const reorderedLessons = ids.map((id, idx) => ({
      ...byId.get(id)!,
      order: idx + 1,
    }));

    const chapters = course.chapters.map((ch) =>
      ch.id === chapterId ? { ...ch, lessons: reorderedLessons } : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async addLessonMedia(
    lessonId: string,
    body: AddLessonMediaDto,
    file?: UploadedFilePayload,
    actorId?: string,
  ): Promise<CourseEntity> {
    const location = await this.findLessonLocation(lessonId);
    const { course, chapter, lesson } = location;

    let addedVideo: VideoItem | null = null;
    let addedMaterial: MaterialItem | null = null;

    if (file) {
      const validated = validateSupplementFile({
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        buffer: file.buffer,
      });
      const saved = await this.uploadsService.saveBuffer(
        'materials',
        file.originalname,
        file.buffer,
      );
      addedMaterial = {
        id: `mat-${randomUUID()}`,
        title: body.title?.trim() || file.originalname,
        url: saved.relativeUrl,
        mimeType: validated.mimeType,
        sizeBytes: saved.sizeBytes,
        downloadCount: 0,
        uploadedBy: actorId,
        chapterId: chapter.id,
        uploadedAt: new Date().toISOString(),
      };
    } else if (
      body.kind === 'video' ||
      (!body.kind && body.url && body.durationSec !== undefined)
    ) {
      if (
        !body.title?.trim() ||
        !body.url?.trim() ||
        !Number.isFinite(Number(body.durationSec)) ||
        Number(body.durationSec) <= 0
      ) {
        throw new BadRequestException({
          code: 'INVALID_VIDEO_PAYLOAD',
          message: 'Video cần có tiêu đề, đường dẫn và thời lượng hợp lệ (> 0).',
        });
      }
      addedVideo = {
        id: `vid-${randomUUID()}`,
        title: body.title.trim(),
        url: body.url.trim(),
        durationSec: Number(body.durationSec),
        viewCount: 0,
      };
    } else if (body.kind === 'material' || body.url?.trim()) {
      if (!body.title?.trim() || !body.url?.trim()) {
        throw new BadRequestException({
          code: 'INVALID_MATERIAL_PAYLOAD',
          message: 'Tài liệu liên kết cần có tiêu đề và đường dẫn.',
        });
      }
      addedMaterial = {
        id: `mat-${randomUUID()}`,
        title: body.title.trim(),
        url: body.url.trim(),
        mimeType: body.mimeType?.trim() || 'application/octet-stream',
        sizeBytes: Number(body.sizeBytes ?? 0),
        downloadCount: 0,
        uploadedBy: actorId,
        chapterId: chapter.id,
        uploadedAt: new Date().toISOString(),
      };
    } else {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_PAYLOAD',
        message: 'Vui lòng tải lên tệp hoặc cung cấp thông tin media hợp lệ.',
      });
    }

    const chapters = course.chapters.map((ch) =>
      ch.id === chapter.id
        ? {
            ...ch,
            lessons: ch.lessons.map((les) =>
              les.id === lesson.id
                ? {
                    ...les,
                    videos: addedVideo
                      ? [...les.videos, addedVideo]
                      : les.videos,
                    materials: addedMaterial
                      ? [...les.materials, addedMaterial]
                      : les.materials,
                  }
                : les,
            ),
          }
        : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async removeLessonMedia(
    lessonId: string,
    mediaId: string,
    confirm = false,
  ): Promise<CourseEntity> {
    const { course, chapter, lesson } =
      await this.findLessonLocation(lessonId);

    const video = lesson.videos.find((v) => v.id === mediaId);
    const material = lesson.materials.find((m) => m.id === mediaId);

    if (!video && !material) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Không tìm thấy video hoặc tài liệu trong bài học.',
      });
    }

    const usage: SubtreeUsage = {
      viewCount: video?.viewCount ?? 0,
      downloadCount: material?.downloadCount ?? 0,
      materialUrls: material ? [material.url] : [],
    };
    this.assertDeleteConfirmed(usage, confirm);

    if (material) {
      await this.uploadsService.deleteByUrl(material.url);
    }

    const chapters = course.chapters.map((ch) =>
      ch.id === chapter.id
        ? {
            ...ch,
            lessons: ch.lessons.map((les) =>
              les.id === lesson.id
                ? {
                    ...les,
                    videos: les.videos.filter((v) => v.id !== mediaId),
                    materials: les.materials.filter((m) => m.id !== mediaId),
                  }
                : les,
            ),
          }
        : ch,
    );

    return this.saveChapters(course.id, chapters);
  }

  async recordMaterialDownload(
    courseId: string,
    materialId: string,
  ): Promise<{ url: string; downloadCount: number }> {
    const course = await this.getById(courseId);
    let matchedMaterial: MaterialItem | null = null;

    const chapters = course.chapters.map((ch) => ({
      ...ch,
      lessons: ch.lessons.map((les) => ({
        ...les,
        materials: les.materials.map((mat) => {
          if (mat.id !== materialId) {
            return mat;
          }
          const updated: MaterialItem = {
            ...mat,
            downloadCount: (mat.downloadCount ?? 0) + 1,
          };
          matchedMaterial = updated;
          return updated;
        }),
      })),
    }));

    if (!matchedMaterial) {
      throw new NotFoundException({
        code: 'MATERIAL_NOT_FOUND',
        message: 'Không tìm thấy tài liệu trong khóa học.',
      });
    }

    const found = matchedMaterial as MaterialItem;
    await this.saveChapters(course.id, chapters);
    return {
      url: found.url,
      downloadCount: found.downloadCount,
    };
  }

  private async saveChapters(
    courseId: string,
    chapters: ChapterEntity[],
  ): Promise<CourseEntity> {
    const updated = await this.persistence.courses.updateById(courseId, {
      chapters,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học.',
      });
    }
    return updated;
  }

  private findChapterOrThrow(
    course: CourseEntity,
    chapterId: string,
  ): ChapterEntity {
    const chapter = course.chapters.find((c) => c.id === chapterId);
    if (!chapter) {
      throw new NotFoundException({
        code: 'CHAPTER_NOT_FOUND',
        message: 'Không tìm thấy chương học.',
      });
    }
    return chapter;
  }

  private findLessonInChapterOrThrow(
    chapter: ChapterEntity,
    lessonId: string,
  ): LessonEntity {
    const lesson = chapter.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new NotFoundException({
        code: 'LESSON_NOT_FOUND',
        message: 'Không tìm thấy bài học.',
      });
    }
    return lesson;
  }

  private async findLessonLocation(lessonId: string): Promise<{
    course: CourseEntity;
    chapter: ChapterEntity;
    lesson: LessonEntity;
  }> {
    const courses = await this.persistence.courses.findAll();
    for (const course of courses) {
      for (const chapter of course.chapters) {
        const lesson = chapter.lessons.find((l) => l.id === lessonId);
        if (lesson) {
          return { course, chapter, lesson };
        }
      }
    }

    throw new NotFoundException({
      code: 'LESSON_NOT_FOUND',
      message: 'Không tìm thấy bài học.',
    });
  }

  private collectChaptersUsage(chapters: ChapterEntity[]): SubtreeUsage {
    const lessons = chapters.flatMap((ch) => ch.lessons);
    return this.collectLessonsUsage(lessons);
  }

  private collectLessonsUsage(lessons: LessonEntity[]): SubtreeUsage {
    let viewCount = 0;
    let downloadCount = 0;
    const materialUrls: string[] = [];

    for (const lesson of lessons) {
      for (const video of lesson.videos) {
        viewCount += video.viewCount ?? 0;
      }
      for (const material of lesson.materials) {
        downloadCount += material.downloadCount ?? 0;
        if (material.url) {
          materialUrls.push(material.url);
        }
      }
    }

    return { viewCount, downloadCount, materialUrls };
  }

  private assertDeleteConfirmed(usage: SubtreeUsage, confirm: boolean): void {
    if ((usage.viewCount > 0 || usage.downloadCount > 0) && !confirm) {
      throw new ConflictException({
        code: 'MEDIA_IN_USE_CONFIRM_REQUIRED',
        message:
          'Nội dung đã có người xem hoặc tải xuống. Vui lòng xác nhận để xóa.',
        details: {
          viewCount: usage.viewCount,
          downloadCount: usage.downloadCount,
        },
      });
    }
  }
}
