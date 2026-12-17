import {
  AuthTokensDto,
  CollectionCounts,
  DemoSnapshotCollections,
  DemoSnapshotPayload,
  PublicUser,
  STORAGE_KEYS,
  STORAGE_KEY_PREFIX,
} from '@lms/shared';

export type CollectionKey = keyof DemoSnapshotCollections;

export interface StoredAuthSession {
  user: PublicUser;
  tokens: AuthTokensDto;
}

export interface LocalStorageMeta {
  stateVersion: number;
  exportedAt: string;
  updatedAt: string;
  dbEnabled?: boolean;
}

const COLLECTION_KEYS: readonly CollectionKey[] = [
  'users',
  'courses',
  'classes',
  'enrollments',
  'video_progress',
  'quizzes',
  'quiz_attempts',
  'assignments',
  'submissions',
  'class_posts',
  'audit_logs',
];

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function isQuotaExceededError(error: unknown): boolean {
  if (!(error instanceof DOMException)) {
    return false;
  }
  return (
    error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error.code === 22 ||
    error.code === 1014
  );
}

/**
 * Strips inline base64 / data URL binaries from payloads before saving to localStorage
 * so browser quota is preserved exclusively for structured metadata.
 */
function sanitizeBinaryReferences<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeBinaryReferences(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      if (
        (key === 'url' || key === 'fileUrl') &&
        typeof val === 'string' &&
        val.startsWith('data:')
      ) {
        sanitized[key] = '';
      } else {
        sanitized[key] = sanitizeBinaryReferences(val);
      }
    }
    return sanitized as T;
  }
  return value;
}

function safeWriteJson(storageKey: string, value: unknown): boolean {
  if (!isBrowser()) {
    return false;
  }
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      return false;
    }
    return false;
  }
}

function safeReadJson<T>(storageKey: string): T | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function normalizeClassTitle(rawName: string): string {
  const cleaned = rawName
    .replace(/\s*[-–—]\s*nhóm\s+sẵn\s+sàng\s+đóng\s+lớp\s*$/iu, '')
    .replace(/\s*nhóm\s+sẵn\s+sàng\s+đóng\s+lớp\s*$/iu, '')
    .trim();
  return cleaned || rawName;
}

export function readCollection<K extends CollectionKey>(
  key: K,
): NonNullable<DemoSnapshotCollections[K]> {
  const storageKey = STORAGE_KEYS[key];
  const parsed = safeReadJson<NonNullable<DemoSnapshotCollections[K]>>(storageKey);
  if (!Array.isArray(parsed)) {
    return [] as unknown as NonNullable<DemoSnapshotCollections[K]>;
  }
  if (key === 'classes') {
    const normalized = (parsed as DemoSnapshotCollections['classes']).map((cls) => ({
      ...cls,
      name: normalizeClassTitle(cls.name) || cls.name,
    }));
    return normalized as unknown as NonNullable<DemoSnapshotCollections[K]>;
  }
  return parsed;
}

export function writeCollection<K extends CollectionKey>(
  key: K,
  items: DemoSnapshotCollections[K],
): boolean {
  const storageKey = STORAGE_KEYS[key];
  const sanitized = sanitizeBinaryReferences(items);
  return safeWriteJson(storageKey, sanitized);
}

export function getMeta(): LocalStorageMeta | null {
  return safeReadJson<LocalStorageMeta>(STORAGE_KEYS.meta);
}

export function setMeta(meta: LocalStorageMeta): boolean {
  return safeWriteJson(STORAGE_KEYS.meta, meta);
}

export function saveSnapshot(payload: DemoSnapshotPayload): boolean {
  if (!isBrowser()) {
    return false;
  }

  let allSaved = true;
  for (const key of COLLECTION_KEYS) {
    const items = payload.collections[key] ?? [];
    const saved = writeCollection(key, items as DemoSnapshotCollections[typeof key]);
    if (!saved) {
      allSaved = false;
    }
  }

  const metaSaved = setMeta({
    stateVersion: payload.stateVersion,
    exportedAt: payload.exportedAt,
    updatedAt: new Date().toISOString(),
  });

  return allSaved && metaSaved;
}

export function loadSnapshot(): DemoSnapshotPayload | null {
  if (!isBrowser()) {
    return null;
  }
  const meta = getMeta();
  const collections: DemoSnapshotCollections = {
    users: readCollection('users'),
    courses: readCollection('courses'),
    classes: readCollection('classes'),
    enrollments: readCollection('enrollments'),
    video_progress: readCollection('video_progress'),
    quizzes: readCollection('quizzes'),
    quiz_attempts: readCollection('quiz_attempts'),
    assignments: readCollection('assignments'),
    submissions: readCollection('submissions'),
    class_posts: readCollection('class_posts'),
    audit_logs: readCollection('audit_logs'),
  };

  const hasAnyRecords = COLLECTION_KEYS.some(
    (key) => (collections[key] ?? []).length > 0,
  );

  if (!meta && !hasAnyRecords) {
    return null;
  }

  return {
    stateVersion: meta?.stateVersion ?? 0,
    exportedAt: meta?.exportedAt ?? new Date().toISOString(),
    collections,
  };
}

export function clearAll(): void {
  if (!isBrowser()) {
    return;
  }
  try {
    const keysToRemove: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

export function saveAuthSession(session: StoredAuthSession): boolean {
  return safeWriteJson(STORAGE_KEYS.auth, session);
}

export function loadAuthSession(): StoredAuthSession | null {
  const parsed = safeReadJson<StoredAuthSession>(STORAGE_KEYS.auth);
  if (
    !parsed ||
    !parsed.user?.id ||
    !parsed.tokens?.accessToken ||
    !parsed.tokens?.refreshToken
  ) {
    return null;
  }
  return parsed;
}

export function clearAuthSession(): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEYS.auth);
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

export function getLocalCounts(): CollectionCounts {
  return {
    users: readCollection('users').length,
    courses: readCollection('courses').length,
    classes: readCollection('classes').length,
    enrollments: readCollection('enrollments').length,
    video_progress: readCollection('video_progress').length,
    quizzes: readCollection('quizzes').length,
    quiz_attempts: readCollection('quiz_attempts').length,
    assignments: readCollection('assignments').length,
    submissions: readCollection('submissions').length,
    class_posts: readCollection('class_posts').length,
    audit_logs: readCollection('audit_logs').length,
  };
}
