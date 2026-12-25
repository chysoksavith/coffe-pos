export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T | null;
  meta?: PaginationMeta;
  errors?: unknown;
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number,
): PaginationMeta {
  const safeLimit = Math.max(1, limit);
  const safePage = Math.max(1, page);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  return {
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}

export function sendSuccess<T>(
  data: T,
  message = 'Success',
): ApiResponse<T> {
  return {
    success: true,
    message,
    data,
  };
}

export const sendResponse = sendSuccess;

export function sendList<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
  message = 'Success',
): ApiResponse<T[]> {
  return {
    success: true,
    message,
    data,
    meta: buildPaginationMeta(total, page, limit),
  };
}

export const sendPaginatedResponse = sendList;

export function sendError(
  message = 'Error',
  errors?: unknown,
): ApiResponse<null> {
  return {
    success: false,
    message,
    data: null,
    ...(errors !== undefined ? { errors } : {}),
  };
}
