import { Module } from '@nestjs/common';
import { QuizExpiryScheduler } from './quiz-expiry.scheduler';
import { QuizzesController } from './quizzes.controller';
import { QuizzesService } from './quizzes.service';

@Module({
  controllers: [QuizzesController],
  providers: [QuizzesService, QuizExpiryScheduler],
  exports: [QuizzesService],
})
export class QuizzesModule {}
