export enum UserRole {
  STUDENT = 'STUDENT',
  LECTURER = 'LECTURER',
  CONTENT_MANAGER = 'CONTENT_MANAGER',
  ACADEMIC_STAFF = 'ACADEMIC_STAFF',
  ADMIN = 'ADMIN',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.STUDENT]: 'Sinh viên',
  [UserRole.LECTURER]: 'Giảng viên',
  [UserRole.CONTENT_MANAGER]: 'NV Quản lý nội dung',
  [UserRole.ACADEMIC_STAFF]: 'NV Giáo vụ',
  [UserRole.ADMIN]: 'Admin',
};

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum RuntimeMode {
  DB_FULL = 'backend+frontend+db',
  LOCALSTORAGE_HYBRID = 'frontend-localstorage+backend',
}

export enum ClassStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export enum CourseStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

export enum QuizStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

export enum AttemptStatus {
  DANG_LAM = 'DangLam',
  DA_NOP = 'DaNop',
}

export enum SubmissionStatus {
  CHUA_NOP = 'ChuaNop',
  DA_NOP = 'DaNop',
  CHO_CHAM = 'ChoCham',
  DA_CO_DIEM = 'DaCoDiem',
}

export enum ClassPostType {
  ANNOUNCEMENT = 'ANNOUNCEMENT',
  TASK = 'TASK',
  NOTE = 'NOTE',
  MATERIAL = 'MATERIAL',
}

export enum AuditAction {
  USER_CREATED = 'USER_CREATED',
  USER_UPDATED = 'USER_UPDATED',
  USER_STATUS_CHANGED = 'USER_STATUS_CHANGED',
  USER_ROLE_CHANGED = 'USER_ROLE_CHANGED',
  PASSWORD_RESET = 'PASSWORD_RESET',
  QUIZ_KEY_UPDATED = 'QUIZ_KEY_UPDATED',
  QUIZ_LOCK_UPDATED = 'QUIZ_LOCK_UPDATED',
  GRADE_EDITED = 'GRADE_EDITED',
  CLASS_CLOSED = 'CLASS_CLOSED',
}
