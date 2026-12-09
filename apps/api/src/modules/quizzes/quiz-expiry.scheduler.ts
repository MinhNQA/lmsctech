import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { QuizzesService } from './quizzes.service';

const QUIZ_EXPIRY_POLL_MS = 15_000;

@Injectable()
export class QuizExpiryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuizExpiryScheduler.name);
  private intervalHandle: NodeJS.Timeout | null = null;

  constructor(private readonly quizzesService: QuizzesService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') {
      return;
    }

    this.intervalHandle = setInterval(() => {
      void this.runSweep();
    }, QUIZ_EXPIRY_POLL_MS);
    this.intervalHandle.unref();
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  async runSweep(): Promise<number> {
    try {
      return await this.quizzesService.autoSubmitExpiredAttempts();
    } catch (error) {
      this.logger.error(
        'Failed to auto-submit expired quiz attempts',
        error instanceof Error ? error.stack : String(error),
      );
      return 0;
    }
  }
}
