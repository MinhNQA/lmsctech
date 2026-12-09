import { PublicUser } from './entities';
import { UserRole, UserStatus } from './enums';

export const DEMO_DEFAULT_PASSWORD = 'Demo@123';

export interface DemoAccountInfo {
  role: UserRole;
  username: string;
  email: string;
  fullName: string;
  studentCode?: string;
  password: string;
  note: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccountInfo[] = [
  {
    role: UserRole.STUDENT,
    username: 'sv.minh',
    email: 'sv.minh@ctech.edu.vn',
    fullName: 'Nguyễn Quang Minh',
    studentCode: 'SV001',
    password: DEMO_DEFAULT_PASSWORD,
    note: 'Học bài, Video gate 80%, Thi trắc nghiệm',
  },
  {
    role: UserRole.LECTURER,
    username: 'gv.an',
    email: 'gv.an@ctech.edu.vn',
    fullName: 'TS. Trần Thị An',
    password: DEMO_DEFAULT_PASSWORD,
    note: 'Giảng dạy, Tạo Quiz, Chấm điểm & sửa điểm',
  },
  {
    role: UserRole.CONTENT_MANAGER,
    username: 'qlnd',
    email: 'qlnd@ctech.edu.vn',
    fullName: 'Lê Minh Châu',
    password: DEMO_DEFAULT_PASSWORD,
    note: 'Quản lý khóa học, Chương/Bài & Học liệu gốc',
  },
  {
    role: UserRole.ACADEMIC_STAFF,
    username: 'giaovu',
    email: 'giaovu@ctech.edu.vn',
    fullName: 'Phạm Hoàng Dũng',
    password: DEMO_DEFAULT_PASSWORD,
    note: 'Mở lớp học phần, Import SV, Đóng lớp & Xuất điểm',
  },
  {
    role: UserRole.ADMIN,
    username: 'admin',
    email: 'admin@ctech.edu.vn',
    fullName: 'Quản trị hệ thống',
    password: DEMO_DEFAULT_PASSWORD,
    note: 'Quản lý tài khoản, RBAC & Nhật ký Audit',
  },
];

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  expiresInSec: number;
  refreshExpiresInSec: number;
}

export interface AuthSessionResponse {
  user: PublicUser;
  tokens: AuthTokensDto;
  activeQuizProtected?: boolean;
}

export interface LoginRequestDto {
  username: string;
  password: string;
}

export interface RefreshTokenRequestDto {
  refreshToken: string;
}

export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
  confirmPassword?: string;
}

export interface UpdateProfileRequestDto {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface CreateUserRequestDto {
  username: string;
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  studentCode?: string;
  phone?: string;
  address?: string;
  status?: UserStatus;
}

export interface UpdateUserRequestDto {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  role?: UserRole;
  studentCode?: string;
  status?: UserStatus;
  unlock?: boolean;
}

export interface ResetUserPasswordRequestDto {
  newPassword: string;
}

export interface BulkImportUserRow {
  rowNumber?: number;
  username: string;
  email: string;
  fullName: string;
  role: UserRole | string;
  studentCode?: string;
  password?: string;
  phone?: string;
}

export interface BulkImportUsersRequestDto {
  rows: BulkImportUserRow[];
  dryRun?: boolean;
}

export interface BulkImportRowResult {
  rowNumber: number;
  username: string;
  email: string;
  valid: boolean;
  errors: string[];
}

export interface BulkImportUsersResultDto {
  dryRun: boolean;
  totalRows: number;
  validCount: number;
  errorCount: number;
  createdCount: number;
  rows: BulkImportRowResult[];
}

export interface UsersListQueryDto {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: number;
  limit?: number;
}

export interface UsersListResponseDto {
  items: PublicUser[];
  total: number;
  page: number;
  limit: number;
}
