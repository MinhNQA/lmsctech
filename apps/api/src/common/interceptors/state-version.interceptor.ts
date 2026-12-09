import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { PersistenceRouterService } from '../../database/persistence-router.service';

@Injectable()
export class StateVersionInterceptor implements NestInterceptor {
  constructor(private readonly persistence: PersistenceRouterService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse<Response>();
    response.setHeader(
      'X-State-Version',
      String(this.persistence.getStateVersion()),
    );

    return next.handle().pipe(
      tap(() => {
        if (!response.headersSent) {
          response.setHeader(
            'X-State-Version',
            String(this.persistence.getStateVersion()),
          );
        }
      }),
    );
  }
}
