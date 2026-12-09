import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse } from '@lms/shared';
import type { Request, Response } from 'express';

const DEFAULT_ERROR_MAP: Record<number, { code: string; message: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    code: 'BAD_REQUEST',
    message: 'Dữ liệu yêu cầu không hợp lệ.',
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHORIZED',
    message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: 'FORBIDDEN',
    message: 'Bạn không có quyền thực hiện thao tác này.',
  },
  [HttpStatus.NOT_FOUND]: {
    code: 'NOT_FOUND',
    message: 'Không tìm thấy tài nguyên yêu cầu.',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: 'Dữ liệu đã tồn tại hoặc xung đột trạng thái.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'Tệp tải lên vượt quá dung lượng cho phép.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'Dịch vụ hiện không khả dụng. Vui lòng thử lại sau.',
  },
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.';
    let details: unknown;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const fallback = DEFAULT_ERROR_MAP[statusCode];
      code = fallback?.code ?? `HTTP_${statusCode}`;
      message = fallback?.message ?? message;

      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        if (exceptionResponse.trim().length > 0) {
          message = exceptionResponse;
        }
      } else if (
        exceptionResponse !== null &&
        typeof exceptionResponse === 'object'
      ) {
        const body = exceptionResponse as Record<string, unknown>;
        if (typeof body.code === 'string' && body.code.trim().length > 0) {
          code = body.code;
        }
        if (Array.isArray(body.message)) {
          details = body.details ?? body.message;
          message =
            typeof body.message[0] === 'string'
              ? body.message[0]
              : (fallback?.message ?? 'Dữ liệu đầu vào không hợp lệ.');
        } else if (
          typeof body.message === 'string' &&
          body.message.trim().length > 0
        ) {
          message = body.message;
          if (body.details !== undefined) {
            details = body.details;
          }
        } else if (body.details !== undefined) {
          details = body.details;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception on ${request?.method ?? ''} ${request?.url ?? ''}: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(
        `Unhandled non-Error exception on ${request?.method ?? ''} ${request?.url ?? ''}`,
      );
    }

    const payload: ApiErrorResponse = {
      statusCode,
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      timestamp: new Date().toISOString(),
      path: request?.url ?? '',
    };

    response.status(statusCode).json(payload);
  }
}
