import { HttpError, ERROR_CODES } from './httpError.js';

/** Keep integer strings accepted by existing clients, without coercing booleans or arrays. */
export const normalizeReviewRating = (value) => {
  if (value === undefined || value === null || value === '') {
    throw new HttpError(400, 'Vui lòng chọn số sao', ERROR_CODES.MISSING_FIELDS);
  }

  const rating = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^[1-5]$/.test(value.trim())
      ? Number(value.trim())
      : NaN;

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, 'Số sao phải là số nguyên từ 1 đến 5', ERROR_CODES.VALIDATION_ERROR);
  }
  return rating;
};
