import { HttpError, ERROR_CODES } from './httpError.js';

const OPTIONS = ['recommended', 'rating_desc', 'reviews_desc', 'price_asc', 'price_desc'];

/** Sorting belongs to the Explore API; existing places/search routes retain their contract. */
export const getExploreSort = (value = 'recommended', kind = 'all') => {
  if (typeof value !== 'string' || !OPTIONS.includes(value)) {
    throw new HttpError(400, 'Kiểu sắp xếp không hợp lệ', ERROR_CODES.VALIDATION_ERROR);
  }
  if (value.startsWith('price_')) {
    if (kind === 'all') {
      throw new HttpError(400, 'Vui lòng chọn một loại địa điểm để so sánh giá cùng đơn vị', ERROR_CODES.VALIDATION_ERROR);
    }
    const price = kind === 'hotel' ? 'pricePerNight' : kind === 'attraction' ? 'admissionFee' : 'price';
    return { [price]: value === 'price_asc' ? 1 : -1, _id: 1 };
  }
  if (value === 'reviews_desc') return { numReviews: -1, rating: -1, name: 1, _id: 1 };
  return { rating: -1, numReviews: -1, name: 1, _id: 1 };
};
