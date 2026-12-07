import { HttpError, ERROR_CODES } from './httpError.js';

/** Community rating is distinct from the hotel's star class and can contain decimals. */
export const parseExploreMinRating = (value) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) {
    throw new HttpError(400, 'minRating phải là số từ 0 đến 5', ERROR_CODES.VALIDATION_ERROR);
  }
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
    throw new HttpError(400, 'minRating phải là số từ 0 đến 5', ERROR_CODES.VALIDATION_ERROR);
  }
  return rating;
};
