import { HttpError, ERROR_CODES } from './httpError.js';
import { EXPLORE_SORTS } from './exploreSort.js';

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

/** Called after query validation; return only effective filters, never arbitrary URL parameters. */
export const exploreFilterMetadata = (kind, params) => {
  const appliedFilters = { type: kind };
  for (const field of ['city', 'search']) {
    const value = params[field]?.trim();
    if (value) appliedFilters[field] = field === 'city' ? value.toLowerCase() : value;
  }
  const ranges = kind === 'attraction' ? ['minFee', 'maxFee'] : kind === 'all'
    ? ['minFee', 'maxFee', 'minPrice', 'maxPrice'] : ['minPrice', 'maxPrice'];
  for (const field of ranges) if (params[field] !== undefined) appliedFilters[field] = Number(params[field]);
  if ((kind === 'hotel' || kind === 'all') && params.stars !== undefined) appliedFilters.stars = Number(params.stars);
  if ((kind === 'restaurant' || kind === 'all') && params.cuisineType?.trim()) appliedFilters.cuisineType = params.cuisineType.trim();
  const minRating = parseExploreMinRating(params.minRating);
  if (minRating !== undefined) appliedFilters.minRating = minRating;
  return {
    sort: params.sort ?? 'recommended',
    appliedFilters,
    availableSorts: Object.entries(EXPLORE_SORTS)
      .filter(([value]) => kind !== 'all' || !value.startsWith('price_'))
      .map(([value, label]) => ({ value, label })),
  };
};
