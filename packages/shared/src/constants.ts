export const STORAGE_KEY_PREFIX = 'lms_ctech_v01_' as const;

export const STORAGE_KEYS = {
  meta: `${STORAGE_KEY_PREFIX}meta`,
  auth: `${STORAGE_KEY_PREFIX}auth`,
  users: `${STORAGE_KEY_PREFIX}users`,
  courses: `${STORAGE_KEY_PREFIX}courses`,
  classes: `${STORAGE_KEY_PREFIX}classes`,
  enrollments: `${STORAGE_KEY_PREFIX}enrollments`,
  video_progress: `${STORAGE_KEY_PREFIX}video_progress`,
  quizzes: `${STORAGE_KEY_PREFIX}quizzes`,
  quiz_attempts: `${STORAGE_KEY_PREFIX}quiz_attempts`,
  assignments: `${STORAGE_KEY_PREFIX}assignments`,
  submissions: `${STORAGE_KEY_PREFIX}submissions`,
  class_posts: `${STORAGE_KEY_PREFIX}class_posts`,
  audit_logs: `${STORAGE_KEY_PREFIX}audit_logs`,
} as const;

export const VIDEO_GATE_THRESHOLD_PERCENT = 80;
export const QUIZ_PASS_THRESHOLD_PERCENT = 50;
export const QUIZ_PASS_SCORE_MIN_EXCLUSIVE = 5;
export const MAX_CLASS_SUPPLEMENT_BYTES = 500 * 1024 * 1024;
export const MAX_SUBMISSION_BYTES = 50 * 1024 * 1024;

export const ALLOWED_SUBMISSION_EXTENSIONS = [
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.zip',
  '.pdf',
] as const;

export const ALLOWED_SUPPLEMENT_EXTENSIONS = [
  '.pdf',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
] as const;

export const ALLOWED_FORUM_ATTACHMENT_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.zip',
] as const;

export const LOGIN_LOCKOUT_THRESHOLD = 5;
export const LOGIN_LOCKOUT_MINUTES = 15;
export const GRADE_EDIT_REASON_THRESHOLD = 3;
export const PASSWORD_MIN_LENGTH = 8;
