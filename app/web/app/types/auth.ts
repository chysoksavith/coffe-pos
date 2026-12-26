export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
  errors?: unknown;
}

export interface RoleSummary {
  id: string;
  name: string;
  label: string;
}

export interface AuthBranchSummary {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}

export type BranchFontSize = 'sm' | 'md' | 'lg';

export interface ActiveBranchOption {
  id: string;
  code: string;
  name: string;
  timezone: string;
  currency: 'USD' | 'KHR';
  exchangeRateKhr: number;
  taxRateBps: number;
  primaryColor?: string | null;
  fontSize?: BranchFontSize;
  isActive: boolean;
  isDefault: boolean;
}

export interface BranchItem {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  timezone: string;
  currency: 'USD' | 'KHR';
  exchangeRateKhr: number;
  taxRateBps: number;
  receiptHeader: string | null;
  receiptFooter: string | null;
  primaryColor: string | null;
  fontSize: BranchFontSize;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: { users: number };
}

export interface ImpersonatorSummary {
  id: string;
  email: string;
  name: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean;
  role: RoleSummary;
  permissions: string[];
  branches?: AuthBranchSummary[];
  impersonatedBy?: ImpersonatorSummary | null;
}

export interface LoginChallengePayload {
  requiresTwoFactor: true;
  challengeToken: string;
  maskedEmail: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  emailDeliveryEnabled: boolean;
}

export interface LoginDirectPayload {
  requiresTwoFactor?: false;
  accessToken: string;
  user: AuthUser;
}

export type LoginResponsePayload = LoginDirectPayload | LoginChallengePayload;

export interface PermissionItem {
  id: string;
  key: string;
  group: string;
  description: string | null;
}

export interface PermissionGroup {
  group: string;
  permissions: PermissionItem[];
}

export interface RoleItem {
  id: string;
  name: string;
  label: string;
  description: string | null;
  isSystem: boolean;
  isDefault: boolean;
  _count: { users: number };
  permissions: PermissionItem[];
}

export interface AdminUserBranchItem {
  isDefault: boolean;
  branch: {
    id: string;
    code: string;
    name: string;
    isActive: boolean;
  };
}

export interface AdminUserItem {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role: RoleSummary;
  branches?: AdminUserBranchItem[];
}
