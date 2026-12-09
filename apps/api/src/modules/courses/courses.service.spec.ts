import { ConflictException, NotFoundException } from '@nestjs/common';
import { CourseStatus } from '@lms/shared';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { UploadsService } from '../../common/storage/uploads.service';
import { DatabaseConnectionService } from '../../database/database-connection.service';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import { CoursesService } from './courses.service';

describe('CoursesService', () => {
  let persistence: PersistenceRouterService;
  let uploadsService: UploadsService;
  let coursesService: CoursesService;
  let tempUploadDir: string;

  beforeEach(async () => {
    tempUploadDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'lms-courses-test-'),
    );
    process.env.UPLOAD_DIR = tempUploadDir;

    const connService = {
      onModuleInit: jest.fn(),
      onModuleDestroy: jest.fn(),
      connect: jest.fn(),
      disconnect: jest.fn(),
      isConnected: jest.fn().mockReturnValue(false),
      getConnection: jest.fn().mockReturnValue(null),
      getCurrentUri: jest.fn(),
    } as unknown as DatabaseConnectionService;

    persistence = new PersistenceRouterService(connService);
    persistence.onModuleInit();

    uploadsService = new UploadsService();
    await uploadsService.onModuleInit();

    coursesService = new CoursesService(persistence, uploadsService);
  });

  afterEach(async () => {
    delete process.env.UPLOAD_DIR;
    await fs.promises.rm(tempUploadDir, { recursive: true, force: true });
  });

  it('creates demo sample PDF on UploadsService init and handles course/chapter/lesson CRUD and reorder', async () => {
    const samplePdf = path.join(
      tempUploadDir,
      'samples',
      'chuong-1-tong-quan-web.pdf',
    );
    expect(fs.existsSync(samplePdf)).toBe(true);

    const course = await coursesService.create({
      code: 'WEB101',
      title: 'Phát triển Web cơ bản',
      subjectCode: 'IT101',
      subjectName: 'Công nghệ Web',
      credits: 3,
      status: CourseStatus.PUBLISHED,
    });

    await expect(
      coursesService.create({
        code: 'web101',
        title: 'Duplicate',
        subjectCode: 'IT101',
        subjectName: 'Web',
        credits: 3,
      }),
    ).rejects.toThrow(ConflictException);

    const listed = await coursesService.list('web101', CourseStatus.PUBLISHED);
    expect(listed).toHaveLength(1);

    let updated = await coursesService.addChapter(course.id, {
      title: 'Chương 1',
    });
    updated = await coursesService.addChapter(course.id, { title: 'Chương 2' });
    expect(updated.chapters.map((c) => c.title)).toEqual([
      'Chương 1',
      'Chương 2',
    ]);

    const ch1 = updated.chapters[0];
    const ch2 = updated.chapters[1];
    updated = await coursesService.reorderChapters(course.id, [ch2.id, ch1.id]);
    expect(updated.chapters.map((c) => c.id)).toEqual([ch2.id, ch1.id]);
    expect(updated.chapters.map((c) => c.order)).toEqual([1, 2]);

    updated = await coursesService.addLesson(course.id, ch1.id, {
      title: 'Bài 1',
    });
    updated = await coursesService.addLesson(course.id, ch1.id, {
      title: 'Bài 2',
    });

    const targetChapter = updated.chapters.find((c) => c.id === ch1.id)!;
    const [les1, les2] = targetChapter.lessons;

    updated = await coursesService.reorderLessons(course.id, ch1.id, [
      les2.id,
      les1.id,
    ]);
    const reorderedLessons = updated.chapters.find(
      (c) => c.id === ch1.id,
    )!.lessons;
    expect(reorderedLessons.map((l) => l.id)).toEqual([les2.id, les1.id]);
    expect(reorderedLessons.map((l) => l.order)).toEqual([1, 2]);
  });

  it('uploads PDF material, increments download count, and enforces MEDIA_IN_USE_CONFIRM_REQUIRED (409) before confirm=true delete', async () => {
    const course = await coursesService.create({
      code: 'DB202',
      title: 'Cơ sở dữ liệu',
      subjectCode: 'IT202',
      subjectName: 'CSDL',
      credits: 3,
    });
    let updated = await coursesService.addChapter(course.id, {
      title: 'Chương 1',
    });
    const chapterId = updated.chapters[0].id;
    updated = await coursesService.addLesson(course.id, chapterId, {
      title: 'Bài 1',
    });
    const lessonId = updated.chapters[0].lessons[0].id;

    // Add video
    updated = await coursesService.addLessonMedia(lessonId, {
      kind: 'video',
      title: 'Video giới thiệu',
      url: 'https://cdn.example.com/intro.mp4',
      durationSec: 120,
    });
    const videoId = updated.chapters[0].lessons[0].videos[0].id;

    // Upload valid PDF material
    const pdfBuffer = Buffer.from('%PDF-1.4\n%test-pdf-content\n%%EOF', 'utf8');
    updated = await coursesService.addLessonMedia(
      lessonId,
      { title: 'Slide bài 1' },
      {
        originalname: 'Slide Chương 1.pdf',
        mimetype: 'application/pdf',
        size: pdfBuffer.length,
        buffer: pdfBuffer,
      },
      'usr-cm-01',
    );
    const material = updated.chapters[0].lessons[0].materials[0];
    expect(material.url).toMatch(/^\/uploads\/materials\/.*slide-chuong-1\.pdf$/);

    const diskPath = path.join(
      tempUploadDir,
      material.url.replace(/^\/uploads\//, ''),
    );
    expect(fs.existsSync(diskPath)).toBe(true);

    // Record download -> downloadCount = 1
    const dlResult = await coursesService.recordMaterialDownload(
      course.id,
      material.id,
    );
    expect(dlResult.downloadCount).toBe(1);

    // Simulate video viewCount = 2
    const currentCourse = await coursesService.getById(course.id);
    currentCourse.chapters[0].lessons[0].videos[0].viewCount = 2;
    await persistence.courses.updateById(course.id, {
      chapters: currentCourse.chapters,
    });

    // Deleting media, lesson, chapter, or course without confirm=true throws 409 MEDIA_IN_USE_CONFIRM_REQUIRED
    try {
      await coursesService.removeLessonMedia(lessonId, material.id, false);
      fail('Expected ConflictException');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'MEDIA_IN_USE_CONFIRM_REQUIRED',
        details: { viewCount: 0, downloadCount: 1 },
      });
    }

    try {
      await coursesService.removeChapter(course.id, chapterId, false);
      fail('Expected ConflictException');
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'MEDIA_IN_USE_CONFIRM_REQUIRED',
        details: { viewCount: 2, downloadCount: 1 },
      });
    }

    // Confirm=true deletes media and local file
    updated = await coursesService.removeLessonMedia(
      lessonId,
      material.id,
      true,
    );
    expect(updated.chapters[0].lessons[0].materials).toHaveLength(0);
    expect(fs.existsSync(diskPath)).toBe(false);

    // Video still has viewCount = 2, so course removal requires confirm=true
    await expect(coursesService.remove(course.id, false)).rejects.toThrow(
      ConflictException,
    );

    const removed = await coursesService.remove(course.id, true);
    expect(removed).toEqual({ deleted: true });
    await expect(coursesService.getById(course.id)).rejects.toThrow(
      NotFoundException,
    );

    // Unused variable check guard
    expect(videoId).toBeDefined();
  });
});
