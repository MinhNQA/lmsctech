import { ApiErrorResponse } from '@lms/shared';
import { ClientApiError } from './types';

export interface HttpRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface HttpResponseEnvelope<T> {
  data: T;
  stateVersion: number | null;
}

const DEFAULT_SERVER_API_BASE_URL = 'http://localhost:4000/api';
const DEFAULT_BROWSER_API_BASE_URL = '/api';

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') {
    const boundApiUrl = process.env.API_URL?.trim();
    if (boundApiUrl) {
      return new URL('/api', boundApiUrl).toString().replace(/\/+$/, '');
    }
    const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
    return configured
      ? configured.replace(/\/+$/, '')
      : DEFAULT_SERVER_API_BASE_URL;
  }

  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  return configured
    ? configured.replace(/\/+$/, '')
    : DEFAULT_BROWSER_API_BASE_URL;
}

const CODE_VI_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
  ACCOUNT_LOCKED: 'Tài khoản tạm thời bị khóa do đăng nhập sai nhiều lần.',
  ACCOUNT_INACTIVE: 'Tài khoản đang bị vô hiệu hóa.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
  CONFLICT: 'Dữ liệu xung đột hoặc đã được cập nhật trước đó.',
  VIDEO_GATE_LOCKED: 'Bạn cần hoàn thành tối thiểu 80% thời lượng video để mở khóa.',
  CLASS_CLOSED: 'Lớp học phần đã đóng, không thể chỉnh sửa dữ liệu.',
  DEMO_CONTROL_DISABLED: 'Chức năng điều khiển demo đang bị tắt trên máy chủ.',
  CANNOT_DEACTIVATE_SELF: 'Không thể tự vô hiệu hóa tài khoản của chính bạn.',
  LAST_ACTIVE_ADMIN_PROTECTED:
    'Không thể vô hiệu hóa hoặc hạ quyền Quản trị viên (Admin) hoạt động cuối cùng.',
  WEAK_PASSWORD:
    'Mật khẩu chưa đáp ứng chính sách bảo mật (tối thiểu 8 ký tự, gồm chữ cái và chữ số).',
  INVALID_CURRENT_PASSWORD: 'Mật khẩu hiện tại không chính xác.',
  MEDIA_IN_USE_CONFIRM_REQUIRED:
    'Học liệu này đã có lượt xem hoặc tải xuống. Vui lòng xác nhận trước khi xóa.',
  CLASS_QUOTA_EXCEEDED:
    'Dung lượng tài liệu bổ trợ của lớp học phần vượt quá giới hạn 500MB.',
  CLASS_CAPACITY_EXCEEDED:
    'Số lượng sinh viên vượt quá sĩ số tối đa của lớp học phần.',
  INVALID_FILE_EXTENSION:
    'Định dạng tệp không được hỗ trợ. Vui lòng kiểm tra loại tệp cho phép.',
  INVALID_MIME_TYPE:
    'MIME type của tệp không hợp lệ hoặc không khớp với phần mở rộng.',
  INVALID_MAGIC_BYTES:
    'Nội dung tệp không khớp chữ ký định dạng hợp lệ.',
  FILE_TOO_LARGE: 'Dung lượng tệp vượt quá giới hạn cho phép.',
  QUIZ_HAS_ATTEMPTS:
    'Bài kiểm tra đã có sinh viên làm bài. Không thể sửa cấu trúc đề; chỉ có thể cập nhật đáp án đúng kèm lý do.',
  QUIZ_LOCKED_BY_LECTURER:
    'Giảng viên đang tạm khóa bài kiểm tra này cho cả lớp.',
  QUIZ_LOCKED_FOR_STUDENT:
    'Giảng viên đã khóa quyền làm bài kiểm tra này đối với tài khoản của bạn.',
  ATTEMPTS_EXHAUSTED: 'Bạn đã sử dụng hết số lượt làm bài cho phép.',
  ATTEMPTS_CANNOT_DECREASE:
    'Không thể giảm số lượt làm bài tối đa xuống thấp hơn hiện tại.',
  QUIZ_NOT_OPEN: 'Bài kiểm tra hiện chưa mở hoặc đã hết thời gian mở đề.',
  ATTEMPT_ALREADY_SUBMITTED: 'Lượt làm bài này đã được nộp trước đó.',
  ALREADY_SUBMITTED:
    'Bạn đã nộp bài tập này rồi. Mỗi bài tập chỉ được nộp duy nhất 1 lần.',
  DEADLINE_PASSED:
    'Đã quá hạn nộp bài. Hệ thống đã khóa chức năng nộp bài.',
  GRADE_EDIT_REASON_REQUIRED:
    'Điểm đã được công bố nhiều lần. Vui lòng nhập lý do chỉnh sửa điểm.',
  INVALID_DEADLINE:
    'Thời hạn nộp bài phải sau thời điểm mở bài.',
  INVALID_SCORE:
    'Điểm số không hợp lệ. Vui lòng nhập điểm từ 0 đến 10 hoặc chọn Vắng.',
  CLASS_CLOSURE_BLOCKED:
    'Không thể đóng lớp học phần do vẫn còn bài kiểm tra đang mở chưa hoàn tất.',
  CLASS_ALREADY_CLOSED:
    'Lớp học phần này đã được đóng trước đó.',
};

function normalizeVietnameseErrorMessage(
  statusCode: number,
  payload?: Partial<ApiErrorResponse> | null,
): string {
  if (payload?.code && CODE_VI_MESSAGES[payload.code]) {
    return CODE_VI_MESSAGES[payload.code];
  }
  if (payload?.message && payload.message.trim().length > 0) {
    return payload.message;
  }

  switch (statusCode) {
    case 400:
      return 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại.';
    case 401:
      return 'Chưa xác thực hoặc phiên đăng nhập đã hết hạn.';
    case 403:
      return 'Bạn không có quyền truy cập tài nguyên này.';
    case 404:
      return 'Không tìm thấy tài nguyên hoặc API endpoint.';
    case 409:
      return 'Thao tác bị xung đột với trạng thái dữ liệu hiện tại.';
    case 423:
      return 'Tài nguyên hoặc tài khoản đang bị khóa tạm thời.';
    case 429:
      return 'Quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau.';
    default:
      return statusCode >= 500
        ? 'Máy chủ gặp sự cố nội bộ. Vui lòng thử lại sau.'
        : 'Không thể xử lý yêu cầu. Vui lòng thử lại.';
  }
}

export interface UploadFormDataOptions {
  method?: 'POST' | 'PATCH';
  signal?: AbortSignal;
  headers?: Record<string, string>;
  idempotencyKey?: string;
}

function isAuthRefreshSkipPath(normalizedPath: string): boolean {
  const pathOnly = normalizedPath.split('?')[0];
  return pathOnly === '/auth/login' || pathOnly === '/auth/refresh';
}

export class HttpClient {
  private readonly explicitBaseUrl?: string;
  private onStateVersion?: (version: number) => void;
  private authTokenProvider?: () => string | null;
  private unauthorizedHandler?: () => Promise<string | null>;
  private refreshInFlight: Promise<string | null> | null = null;

  constructor(options?: {
    baseUrl?: string;
    onStateVersion?: (version: number) => void;
    authTokenProvider?: () => string | null;
    unauthorizedHandler?: () => Promise<string | null>;
  }) {
    const trimmed = options?.baseUrl?.trim();
    this.explicitBaseUrl = trimmed ? trimmed.replace(/\/+$/, '') : undefined;
    this.onStateVersion = options?.onStateVersion;
    this.authTokenProvider = options?.authTokenProvider;
    this.unauthorizedHandler = options?.unauthorizedHandler;
  }

  private getBaseUrl(): string {
    return this.explicitBaseUrl ?? getApiBaseUrl();
  }

  public setStateVersionListener(listener: (version: number) => void): void {
    this.onStateVersion = listener;
  }

  public setAuthTokenProvider(provider: () => string | null): void {
    this.authTokenProvider = provider;
  }

  public setUnauthorizedHandler(handler: () => Promise<string | null>): void {
    this.unauthorizedHandler = handler;
  }

  public async requestWithMeta<T>(
    path: string,
    options: HttpRequestOptions = {},
    hasRetried = false,
  ): Promise<HttpResponseEnvelope<T>> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers ?? {}),
    };

    if (options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    return this.executeRequestWithMeta<T>(
      normalizedPath,
      {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      },
      hasRetried,
    );
  }

  public async uploadFormDataWithMeta<T>(
    path: string,
    formData: FormData,
    options: UploadFormDataOptions = {},
    hasRetried = false,
  ): Promise<HttpResponseEnvelope<T>> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers ?? {}),
    };
    // Never set Content-Type for FormData so fetch injects multipart boundary automatically
    delete headers['Content-Type'];
    delete headers['content-type'];
    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    return this.executeRequestWithMeta<T>(
      normalizedPath,
      {
        method: options.method ?? 'POST',
        headers,
        body: formData,
        signal: options.signal,
      },
      hasRetried,
    );
  }

  public async uploadFormData<T>(
    path: string,
    formData: FormData,
    options: UploadFormDataOptions = {},
  ): Promise<T> {
    const result = await this.uploadFormDataWithMeta<T>(path, formData, options);
    return result.data;
  }

  public async downloadProtectedFile(
    path: string,
    fallbackFilename = 'tai-lieu',
  ): Promise<{ kind: 'blob'; blob: Blob; filename: string } | { kind: 'json'; data: unknown }> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const baseUrl = this.getBaseUrl();
    const url =
      /^https?:\/\//i.test(normalizedPath) ||
      (baseUrl.length > 0 &&
        (normalizedPath === baseUrl || normalizedPath.startsWith(`${baseUrl}/`)))
        ? normalizedPath
        : `${baseUrl}${normalizedPath}`;

    const runFetch = async (overrideToken?: string): Promise<Response> => {
      const headers: Record<string, string> = {};
      const token = overrideToken ?? this.authTokenProvider?.();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return fetch(url, {
        method: 'GET',
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
    };

    let response: Response;
    try {
      response = await runFetch();
    } catch (error) {
      throw new ClientApiError({
        message: 'Không thể kết nối tới máy chủ API để tải tệp.',
        statusCode: 0,
        code: 'NETWORK_ERROR',
        details: error instanceof Error ? error.message : String(error),
        isNetworkError: true,
        path: normalizedPath,
      });
    }

    if (response.status === 401 && this.unauthorizedHandler) {
      try {
        if (!this.refreshInFlight) {
          this.refreshInFlight = this.unauthorizedHandler().finally(() => {
            this.refreshInFlight = null;
          });
        }
        const nextToken = await this.refreshInFlight;
        if (nextToken) {
          response = await runFetch(nextToken);
        }
      } catch {
        // Fall through
      }
    }

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok) {
      let parsedErr: Partial<ApiErrorResponse> | null = null;
      if (contentType.includes('application/json')) {
        parsedErr = (await response.json().catch(() => null)) as Partial<ApiErrorResponse> | null;
      }
      throw new ClientApiError({
        message: normalizeVietnameseErrorMessage(response.status, parsedErr),
        statusCode: parsedErr?.statusCode ?? response.status,
        code: parsedErr?.code ?? `HTTP_${response.status}`,
        details: parsedErr?.details,
        timestamp: parsedErr?.timestamp,
        path: parsedErr?.path ?? normalizedPath,
      });
    }

    if (contentType.includes('application/json')) {
      const data = await response.json();
      return { kind: 'json', data };
    }

    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";\n]+)"?/i);
    const filename = match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;
    return { kind: 'blob', blob, filename };
  }

  private async executeRequestWithMeta<T>(
    normalizedPath: string,
    init: {
      method: string;
      headers: Record<string, string>;
      body?: BodyInit;
      signal?: AbortSignal;
    },
    hasRetried = false,
  ): Promise<HttpResponseEnvelope<T>> {
    const url = `${this.getBaseUrl()}${normalizedPath}`;
    const headers: Record<string, string> = { ...init.headers };

    if (!headers['Authorization'] && this.authTokenProvider) {
      const token = this.authTokenProvider();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: init.method,
        headers,
        body: init.body,
        credentials: 'include',
        cache: 'no-store',
        signal: init.signal,
      });
    } catch (error) {
      throw new ClientApiError({
        message: 'Không thể kết nối tới máy chủ API. Hệ thống đang chạy ở chế độ ngoại tuyến.',
        statusCode: 0,
        code: 'NETWORK_ERROR',
        details: error instanceof Error ? error.message : String(error),
        isNetworkError: true,
        path: normalizedPath,
      });
    }

    const rawStateVersion = response.headers.get('X-State-Version');
    const parsedVersion =
      rawStateVersion !== null && rawStateVersion.trim() !== ''
        ? Number(rawStateVersion)
        : NaN;
    const stateVersion = Number.isFinite(parsedVersion) ? parsedVersion : null;

    if (stateVersion !== null && this.onStateVersion) {
      this.onStateVersion(stateVersion);
    }

    if (
      response.status === 401 &&
      !hasRetried &&
      this.unauthorizedHandler &&
      !isAuthRefreshSkipPath(normalizedPath)
    ) {
      try {
        if (!this.refreshInFlight) {
          this.refreshInFlight = this.unauthorizedHandler().finally(() => {
            this.refreshInFlight = null;
          });
        }
        const nextToken = await this.refreshInFlight;
        if (nextToken) {
          return await this.executeRequestWithMeta<T>(
            normalizedPath,
            {
              ...init,
              headers: {
                ...init.headers,
                Authorization: `Bearer ${nextToken}`,
              },
            },
            true,
          );
        }
      } catch {
        // Fall through to normal 401 error handling
      }
    }

    const contentType = response.headers.get('content-type') || '';
    let parsedBody: unknown = null;
    if (contentType.includes('application/json')) {
      try {
        parsedBody = await response.json();
      } catch {
        parsedBody = null;
      }
    } else {
      const text = await response.text().catch(() => '');
      parsedBody = text.length > 0 ? { message: text } : null;
    }

    if (!response.ok) {
      const apiErr = (parsedBody && typeof parsedBody === 'object'
        ? parsedBody
        : null) as Partial<ApiErrorResponse> | null;

      throw new ClientApiError({
        message: normalizeVietnameseErrorMessage(response.status, apiErr),
        statusCode: apiErr?.statusCode ?? response.status,
        code: apiErr?.code ?? `HTTP_${response.status}`,
        details: apiErr?.details,
        timestamp: apiErr?.timestamp,
        path: apiErr?.path ?? normalizedPath,
      });
    }

    return {
      data: parsedBody as T,
      stateVersion,
    };
  }

  public async request<T>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<T> {
    const result = await this.requestWithMeta<T>(path, options);
    return result.data;
  }
}

export const sharedHttpClient = new HttpClient();
