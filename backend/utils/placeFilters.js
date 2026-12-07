import mongoose from 'mongoose';
import escapeRegex from './escapeRegex.js';
import { HttpError, ERROR_CODES } from './httpError.js';

const invalid = (message) => {
  throw new HttpError(400, message, ERROR_CODES.VALIDATION_ERROR);
};

const text = (value, field, maxLength = 200) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > maxLength) {
    invalid(`${field} phải là chuỗi tối đa ${maxLength} ký tự`);
  }
  return value.trim() || undefined;
};

const price = (value, field) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) {
    invalid(`${field} phải là số không âm`);
  }
  return Number(value);
};

const priceRange = (params, minField, maxField) => {
  const min = price(params[minField], minField);
  const max = price(params[maxField], maxField);
  if (min !== undefined && max !== undefined && min > max) {
    invalid(`${minField} phải nhỏ hơn hoặc bằng ${maxField}`);
  }
  if (min === undefined && max === undefined) return undefined;
  return { ...(min !== undefined && { $gte: min }), ...(max !== undefined && { $lte: max }) };
};

/** Shared by per-type lists and the combined list, including aggregation's explicit ObjectId cast. */
export const buildPlaceFilter = (type, params, { allTypes = false } = {}) => {
  const filter = {};
  const city = text(params.city, 'city', 24);
  if (city) {
    if (!/^[a-f\d]{24}$/i.test(city)) invalid('city phải là ID thành phố hợp lệ');
    filter.city = new mongoose.Types.ObjectId(city);
  }
  const search = text(params.search, 'search');
  if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };

  const kind = type.toLowerCase();
  if (kind === 'hotel' && params.stars !== undefined) {
    if (typeof params.stars !== 'string' || !/^[1-5]$/.test(params.stars)) {
      invalid('stars phải là số nguyên từ 1 đến 5');
    }
    filter.stars = Number(params.stars);
  }
  if (kind === 'restaurant') {
    const cuisine = text(params.cuisineType, 'cuisineType', 100);
    if (cuisine) filter.cuisineType = { $regex: escapeRegex(cuisine), $options: 'i' };
  }

  const feeRange = kind === 'attraction' ? priceRange(params, 'minFee', 'maxFee') : undefined;
  // On /all, the common price range also applies to admission fees unless explicitly overridden.
  const commonRange = kind !== 'attraction' || allTypes ? priceRange(params, 'minPrice', 'maxPrice') : undefined;
  const range = kind === 'attraction' ? (feeRange ?? commonRange) : commonRange;
  if (range) {
    const field = kind === 'attraction' ? 'admissionFee' : kind === 'hotel' ? 'pricePerNight' : 'price';
    filter[field] = range;
  }
  return filter;
};
