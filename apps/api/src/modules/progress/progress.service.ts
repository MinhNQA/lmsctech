import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type ChapterEntity,
  type ChapterProgressSummaryDto,
  type ClassEntity,
  type ClassLearningViewDto,
  ClassStatus,
  type CourseEntity,
  type LessonEntity,
  type PublicUser,
  type QuizAttemptEntity,
  type QuizEntity,
  QuizStatus,
  type StudentClassProgressRowDto,
  type StudentCourseProgressSummaryDto,
  type UpdateVideoProgressRequestDto,
  type UpdateVideoProgressResponseDto,
  UserRole,
  type VideoItem,
  type VideoProgressDetailDto,
  type VideoProgressEntity,
  type WatchedInterval,
} from '@lms/shared';
import { randomUUID } from 'crypto';
import {
  collectCourseVideos,
  computeClassCompletion,
  extractYearFromTermCode,
  normalizeClassTitle,
} from '../../common/utils/completion.util';
import { PersistenceRouterService } from '../../database/persistence-router.service';
import {
  computeChapterWatchSummary,
  mergeWatchedIntervals,
} from '../../common/utils/video-intervals.util';

@Injectable()
export class ProgressService {
  constructor(private readonly persistence: PersistenceRouterService) {}

  async recordVideoProgress(
    videoId: string,
    dto: UpdateVideoProgressRequestDto,
    student: PublicUser,
  ): Promise<UpdateVideoProgressResponseDto> {
    const enrollment = await this.persistence.enrollments.findOne({
      classId: dto.classId,
      studentId: student.id,
    });
    if (!enrollment) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn chưa được ghi danh vào lớp học này.',
      });
    }

    const classEntity = await this.persistence.classes.findById(dto.classId);
    if (!classEntity) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }

    if (classEntity.status !== ClassStatus.OPEN) {
      throw new BadRequestException({
        code: 'CLASS_CLOSED',
        message: 'Lớp học đã đóng, không thể ghi nhận tiến độ học tập.',
      });
    }

    const course = await this.persistence.courses.findById(classEntity.courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học của lớp.',
      });
    }

    if (dto.courseId && dto.courseId !== course.id) {
      throw new BadRequestException({
        code: 'COURSE_CLASS_MISMATCH',
        message: 'Khóa học không khớp với lớp học đã chọn.',
      });
    }

    const found = this.findVideoInCourse(course, videoId);
    if (!found) {
      throw new NotFoundException({
        code: 'VIDEO_NOT_FOUND',
        message: 'Không tìm thấy video bài học.',
      });
    }

    if (dto.chapterId && found.chapter.id !== dto.chapterId) {
      throw new BadRequestException({
        code: 'CHAPTER_VIDEO_MISMATCH',
        message: 'Video không thuộc chương học đã chỉ định.',
      });
    }

    const authoritativeDuration =
      found.video.durationSec > 0
        ? found.video.durationSec
        : Math.max(0, Number(dto.durationSec ?? 0));

    const existing = await this.persistence.videoProgress.findOne({
      studentId: student.id,
      classId: classEntity.id,
      videoId,
    });

    const combinedIntervals: WatchedInterval[] = [
      ...(existing?.watchedIntervals ?? []),
      ...(dto.intervals ?? []),
    ];
    const merged = mergeWatchedIntervals(
      combinedIntervals,
      authoritativeDuration,
    );

    const rawPos = Number(dto.lastPositionSec ?? 0);
    const clampedPos =
      authoritativeDuration > 0
        ? Math.max(0, Math.min(authoritativeDuration, rawPos))
        : Math.max(0, rawPos);
    const now = new Date().toISOString();

    let progress: VideoProgressEntity;
    if (existing) {
      const updated = await this.persistence.videoProgress.updateById(
        existing.id,
        {
          courseId: course.id,
          chapterId: found.chapter.id,
          durationSec: authoritativeDuration,
          watchedIntervals: merged.watchedIntervals,
          watchedSec: merged.watchedSec,
          percent: merged.percent,
          lastPositionSec: clampedPos,
          updatedAt: now,
        },
      );
      progress = updated!;
    } else {
      progress = await this.persistence.videoProgress.create({
        id: `vpr-${randomUUID()}`,
        studentId: student.id,
        classId: classEntity.id,
        courseId: course.id,
        chapterId: found.chapter.id,
        videoId,
        durationSec: authoritativeDuration,
        watchedIntervals: merged.watchedIntervals,
        watchedSec: merged.watchedSec,
        percent: merged.percent,
        lastPositionSec: clampedPos,
        updatedAt: now,
      });

      const updatedChapters = course.chapters.map((ch) =>
        ch.id === found.chapter.id
          ? {
              ...ch,
              lessons: ch.lessons.map((les) =>
                les.id === found.lesson.id
                  ? {
                      ...les,
                      videos: les.videos.map((v) =>
                        v.id === found.video.id
                          ? { ...v, viewCount: (v.viewCount ?? 0) + 1 }
                          : v,
                      ),
                    }
                  : les,
              ),
            }
          : ch,
      );
      await this.persistence.courses.updateById(course.id, {
        chapters: updatedChapters,
      });
    }

    const classProgress = await this.persistence.videoProgress.findMany({
      studentId: student.id,
      classId: classEntity.id,
    });
    const chapterSummary = this.buildChapterProgressSummary(
      found.chapter,
      classProgress,
    );

    return { progress, chapterSummary };
  }

  async getMyProgress(
    student: PublicUser,
  ): Promise<StudentCourseProgressSummaryDto[]> {
    const [
      enrollments,
      courses,
      classes,
      users,
      studentProgress,
      allQuizzes,
      studentAttempts,
    ] = await Promise.all([
      this.persistence.enrollments.findMany({ studentId: student.id }),
      this.persistence.courses.findAll(),
      this.persistence.classes.findAll(),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ studentId: student.id }),
      this.persistence.quizzes.findAll(),
      this.persistence.quizAttempts.findMany({ studentId: student.id }),
    ]);

    const courseById = new Map(courses.map((c) => [c.id, c]));
    const classById = new Map(classes.map((c) => [c.id, c]));
    const userById = new Map(users.map((u) => [u.id, u]));

    const publishedQuizzesByClass = new Map<string, QuizEntity[]>();
    for (const quiz of allQuizzes) {
      if (quiz.status !== QuizStatus.PUBLISHED) {
        continue;
      }
      const list = publishedQuizzesByClass.get(quiz.classId) ?? [];
      list.push(quiz);
      publishedQuizzesByClass.set(quiz.classId, list);
    }

    const attemptsByClass = new Map<string, QuizAttemptEntity[]>();
    for (const attempt of studentAttempts) {
      const list = attemptsByClass.get(attempt.classId) ?? [];
      list.push(attempt);
      attemptsByClass.set(attempt.classId, list);
    }

    const summaries: StudentCourseProgressSummaryDto[] = [];

    for (const enrollment of enrollments) {
      const classEntity = classById.get(enrollment.classId);
      if (!classEntity) {
        continue;
      }
      const course = courseById.get(classEntity.courseId);
      if (!course) {
        continue;
      }

      const lecturer = userById.get(classEntity.lecturerId);
      const classProgress = studentProgress.filter(
        (p) => p.classId === classEntity.id,
      );
      const chapters = this.buildCourseChapterSummaries(course, classProgress);
      const allVideos = collectCourseVideos(course);
      const overallVideoPercent = computeChapterWatchSummary(
        allVideos,
        classProgress,
      ).percent;
      const publishedQuizzes = publishedQuizzesByClass.get(classEntity.id) ?? [];
      const classAttempts = attemptsByClass.get(classEntity.id) ?? [];
      const completion = computeClassCompletion(
        allVideos,
        classProgress,
        publishedQuizzes,
        classAttempts,
      );

      summaries.push({
        classId: classEntity.id,
        classCode: classEntity.code,
        className: normalizeClassTitle(classEntity.name),
        courseTitle: course.title,
        lecturerName: lecturer?.fullName ?? '',
        year: extractYearFromTermCode(classEntity.termCode, classEntity.year),
        schedule: classEntity.schedule,
        classStatus: classEntity.status,
        overallVideoPercent,
        videoCompletionPercent: completion.videoCompletionPercent,
        quizCompletionPercent: completion.quizCompletionPercent,
        completionPercent: completion.completionPercent,
        completedVideos: completion.completedVideos,
        totalVideos: completion.totalVideos,
        passedQuizzes: completion.passedQuizzes,
        totalQuizzes: completion.totalQuizzes,
        isCompleted: completion.isCompleted,
        chaptersUnlocked: chapters.filter((c) => c.quizUnlocked).length,
        totalChapters: chapters.length,
        chapters,
      });
    }

    return summaries.sort((a, b) => a.classCode.localeCompare(b.classCode));
  }

  async getClassLearningView(
    classId: string,
    user: PublicUser,
  ): Promise<ClassLearningViewDto> {
    const classEntity = await this.persistence.classes.findById(classId);
    if (!classEntity) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }

    await this.assertLearningViewAccess(classEntity, user);

    const course = await this.persistence.courses.findById(classEntity.courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học.',
      });
    }

    const [lecturer, enrolledCount, studentProgress, classQuizzes, studentAttempts] =
      await Promise.all([
        this.persistence.users.findById(classEntity.lecturerId),
        this.persistence.enrollments.count({ classId: classEntity.id }),
        user.role === UserRole.STUDENT
          ? this.persistence.videoProgress.findMany({
              studentId: user.id,
              classId: classEntity.id,
            })
          : Promise.resolve<VideoProgressEntity[]>([]),
        this.persistence.quizzes.findMany({ classId: classEntity.id }),
        user.role === UserRole.STUDENT
          ? this.persistence.quizAttempts.findMany({
              studentId: user.id,
              classId: classEntity.id,
            })
          : Promise.resolve<QuizAttemptEntity[]>([]),
      ]);

    const publishedQuizzes = classQuizzes.filter(
      (q) => q.status === QuizStatus.PUBLISHED,
    );
    const chapters = this.buildCourseChapterSummaries(course, studentProgress);
    const allVideos = collectCourseVideos(course);
    const overallVideoPercent = computeChapterWatchSummary(
      allVideos,
      studentProgress,
    ).percent;
    const completion = computeClassCompletion(
      allVideos,
      studentProgress,
      publishedQuizzes,
      studentAttempts,
    );

    return {
      classInfo: {
        ...classEntity,
        name: normalizeClassTitle(classEntity.name),
        year: extractYearFromTermCode(classEntity.termCode, classEntity.year),
        courseTitle: course.title,
        courseCode: course.code,
        lecturerName: lecturer?.fullName ?? '',
        enrolledCount,
        studentProgressPercent:
          user.role === UserRole.STUDENT
            ? completion.completionPercent
            : undefined,
      },
      course,
      chapters,
      overallVideoPercent,
      videoCompletionPercent: completion.videoCompletionPercent,
      quizCompletionPercent: completion.quizCompletionPercent,
      completionPercent: completion.completionPercent,
      completedVideos: completion.completedVideos,
      totalVideos: completion.totalVideos,
      passedQuizzes: completion.passedQuizzes,
      totalQuizzes: completion.totalQuizzes,
      isCompleted: completion.isCompleted,
      supplementaryMaterials: classEntity.supplementaryMaterials ?? [],
    };
  }

  async getClassStudentProgress(
    classId: string,
    user: PublicUser,
  ): Promise<StudentClassProgressRowDto[]> {
    const classEntity = await this.persistence.classes.findById(classId);
    if (!classEntity) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
      });
    }

    if (
      user.role !== UserRole.ACADEMIC_STAFF &&
      user.role !== UserRole.ADMIN &&
      !(
        user.role === UserRole.LECTURER &&
        classEntity.lecturerId === user.id
      )
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền xem tiến độ lớp học này.',
      });
    }

    const course = await this.persistence.courses.findById(classEntity.courseId);
    if (!course) {
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'Không tìm thấy khóa học.',
      });
    }

    const [
      enrollments,
      users,
      allClassProgress,
      classQuizzes,
      classAttempts,
    ] = await Promise.all([
      this.persistence.enrollments.findMany({ classId: classEntity.id }),
      this.persistence.users.findAll(),
      this.persistence.videoProgress.findMany({ classId: classEntity.id }),
      this.persistence.quizzes.findMany({ classId: classEntity.id }),
      this.persistence.quizAttempts.findMany({ classId: classEntity.id }),
    ]);

    const publishedQuizzes = classQuizzes.filter(
      (q) => q.status === QuizStatus.PUBLISHED,
    );
    const userById = new Map(users.map((u) => [u.id, u]));
    const progressByStudent = new Map<string, VideoProgressEntity[]>();
    for (const entry of allClassProgress) {
      const list = progressByStudent.get(entry.studentId) ?? [];
      list.push(entry);
      progressByStudent.set(entry.studentId, list);
    }

    const attemptsByStudent = new Map<string, QuizAttemptEntity[]>();
    for (const attempt of classAttempts) {
      const list = attemptsByStudent.get(attempt.studentId) ?? [];
      list.push(attempt);
      attemptsByStudent.set(attempt.studentId, list);
    }

    const allVideos = collectCourseVideos(course);
    const rows: StudentClassProgressRowDto[] = [];

    for (const enrollment of enrollments) {
      const student = userById.get(enrollment.studentId);
      if (!student) {
        continue;
      }

      const studentProgress = progressByStudent.get(student.id) ?? [];
      const studentAttempts = attemptsByStudent.get(student.id) ?? [];
      const chapters = this.buildCourseChapterSummaries(
        course,
        studentProgress,
      );
      const overallVideoPercent = computeChapterWatchSummary(
        allVideos,
        studentProgress,
      ).percent;
      const completion = computeClassCompletion(
        allVideos,
        studentProgress,
        publishedQuizzes,
        studentAttempts,
      );

      rows.push({
        studentId: student.id,
        studentCode: student.studentCode ?? student.username,
        fullName: student.fullName,
        email: student.email,
        overallVideoPercent,
        videoCompletionPercent: completion.videoCompletionPercent,
        quizCompletionPercent: completion.quizCompletionPercent,
        completionPercent: completion.completionPercent,
        completedVideos: completion.completedVideos,
        totalVideos: completion.totalVideos,
        passedQuizzes: completion.passedQuizzes,
        totalQuizzes: completion.totalQuizzes,
        isCompleted: completion.isCompleted,
        chaptersUnlocked: chapters.filter((c) => c.quizUnlocked).length,
        totalChapters: chapters.length,
      });
    }

    return rows.sort((a, b) => a.studentCode.localeCompare(b.studentCode));
  }

  private async assertLearningViewAccess(
    classEntity: ClassEntity,
    user: PublicUser,
  ): Promise<void> {
    if (
      user.role === UserRole.ACADEMIC_STAFF ||
      user.role === UserRole.CONTENT_MANAGER ||
      user.role === UserRole.ADMIN
    ) {
      return;
    }

    if (user.role === UserRole.LECTURER) {
      if (classEntity.lecturerId !== user.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Bạn không phải giảng viên phụ trách lớp học này.',
        });
      }
      return;
    }

    if (user.role === UserRole.STUDENT) {
      const enrollment = await this.persistence.enrollments.findOne({
        classId: classEntity.id,
        studentId: user.id,
      });
      if (!enrollment) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Bạn chưa được ghi danh vào lớp học này.',
        });
      }
      return;
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền truy cập lớp học này.',
    });
  }

  private findVideoInCourse(
    course: CourseEntity,
    videoId: string,
  ): {
    chapter: ChapterEntity;
    lesson: LessonEntity;
    video: VideoItem;
  } | null {
    for (const chapter of course.chapters) {
      for (const lesson of chapter.lessons) {
        const video = lesson.videos.find((v) => v.id === videoId);
        if (video) {
          return { chapter, lesson, video };
        }
      }
    }
    return null;
  }

  private buildCourseChapterSummaries(
    course: CourseEntity,
    progressList: VideoProgressEntity[],
  ): ChapterProgressSummaryDto[] {
    return [...course.chapters]
      .sort((a, b) => a.order - b.order)
      .map((chapter) => this.buildChapterProgressSummary(chapter, progressList));
  }

  private buildChapterProgressSummary(
    chapter: ChapterEntity,
    progressList: VideoProgressEntity[],
  ): ChapterProgressSummaryDto {
    const sortedLessons = [...chapter.lessons].sort(
      (a, b) => a.order - b.order,
    );
    const lessonVideos = sortedLessons.flatMap((lesson) =>
      lesson.videos.map((video) => ({ lesson, video })),
    );

    const videoIds = new Set(lessonVideos.map((entry) => entry.video.id));
    const chapterProgress = progressList.filter((p) =>
      videoIds.has(p.videoId),
    );
    const progressByVideoId = new Map(
      chapterProgress.map((p) => [p.videoId, p]),
    );

    const watchSummary = computeChapterWatchSummary(
      lessonVideos.map((entry) => entry.video),
      chapterProgress,
    );

    const videos: VideoProgressDetailDto[] = lessonVideos.map(
      ({ lesson, video }) => {
        const entry = progressByVideoId.get(video.id);
        const merged = entry
          ? mergeWatchedIntervals(entry.watchedIntervals, video.durationSec)
          : null;

        return {
          videoId: video.id,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          title: video.title,
          url: video.url,
          durationSec: video.durationSec,
          watchedSec: merged ? merged.watchedSec : 0,
          percent: merged ? merged.percent : 0,
          lastPositionSec: entry?.lastPositionSec ?? 0,
          watchedIntervals: merged ? merged.watchedIntervals : [],
        };
      },
    );

    return {
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      order: chapter.order,
      totalDurationSec: watchSummary.totalDurationSec,
      totalWatchedSec: watchSummary.totalWatchedSec,
      percent: watchSummary.percent,
      videoCount: lessonVideos.length,
      quizUnlocked: watchSummary.unlocked,
      bypassedNoVideo: lessonVideos.length === 0,
      videos,
    };
  }
}
