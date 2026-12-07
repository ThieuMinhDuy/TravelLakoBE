import { HttpError, ERROR_CODES } from './httpError.js';

export const MAX_REVIEW_COMMENT_LENGTH = 2000;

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

/** Trim only the outer whitespace; preserve punctuation, accents and line breaks in the review. */
export const normalizeReviewComment = (value) => {
  if (value === undefined || value === null || value === '') {
    throw new HttpError(400, 'Vui lòng nhập nội dung đánh giá', ERROR_CODES.MISSING_FIELDS);
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Nội dung đánh giá phải là chuỗi', ERROR_CODES.VALIDATION_ERROR);
  }

  const comment = value.trim();
  if (!comment) {
    throw new HttpError(400, 'Nội dung đánh giá không được chỉ chứa khoảng trắng', ERROR_CODES.VALIDATION_ERROR);
  }
  if (comment.length > MAX_REVIEW_COMMENT_LENGTH) {
    throw new HttpError(400, `Nội dung đánh giá không được vượt quá ${MAX_REVIEW_COMMENT_LENGTH} ký tự`, ERROR_CODES.VALIDATION_ERROR);
  }
  return comment;
};
