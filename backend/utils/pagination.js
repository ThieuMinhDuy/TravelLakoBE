import { HttpError, ERROR_CODES } from './httpError.js';

export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 100;

const positiveInteger = (value, fallback, field) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new HttpError(400, `${field} phải là số nguyên dương`, ERROR_CODES.VALIDATION_ERROR);
  }
  return Number(value);
};

/** Opt-in on existing endpoints so clients which paginate locally keep working. */
export const parsePagination = (query, { required = false } = {}) => {
  if (!required && query.page === undefined && query.limit === undefined) return null;
  const page = positiveInteger(query.page, 1, 'page');
  const limit = positiveInteger(query.limit, DEFAULT_PAGE_SIZE, 'limit');
  if (limit > MAX_PAGE_SIZE) {
    throw new HttpError(400, `limit không được vượt quá ${MAX_PAGE_SIZE}`, ERROR_CODES.VALIDATION_ERROR);
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new HttpError(400, 'page quá lớn', ERROR_CODES.VALIDATION_ERROR);
  }
  return { page, limit, skip };
};

export const paginationMetadata = (total, { page, limit }) => ({
  page,
  limit,
  totalPages: Math.ceil(total / limit),
  hasNextPage: page < Math.ceil(total / limit),
  hasPreviousPage: total > 0 && page > 1,
});
