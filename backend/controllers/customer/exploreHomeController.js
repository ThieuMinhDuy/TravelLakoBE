import asyncHandler from 'express-async-handler';
import City from '../../models/cityModel.js';
import { parsePagination } from '../../utils/pagination.js';
import { getExploreSort } from '../../utils/exploreSort.js';
import { exploreSources, unionExploreSources, exploreCityStages } from '../../utils/exploreQuery.js';
import { HttpError, ERROR_CODES } from '../../utils/httpError.js';

export const EXPLORE_LABELS = Object.freeze({
  attraction: 'Điểm tham quan', hotel: 'Khách sạn', restaurant: 'Nhà hàng', cafe: 'Quán cà phê',
});

const getExploreHome = asyncHandler(async (req, res) => {
  const { limit } = parsePagination({ limit: req.query.limit ?? '6' }, { required: true });
  if (limit > 12) throw new HttpError(400, 'Trang chủ chỉ lấy tối đa 12 địa điểm mỗi nhóm', ERROR_CODES.VALIDATION_ERROR);
  const sources = exploreSources('all', { city: req.query.city });
  const cityId = sources[0].pipeline[0].$match.city;
  const selectedCity = cityId ? await City.findById(cityId).select('name image description coordinates').lean() : null;
  if (cityId && !selectedCity) throw new HttpError(404, 'Không tìm thấy thành phố', ERROR_CODES.CITY_NOT_FOUND);
  const sort = { ...getExploreSort('recommended'), kind: 1 };
  const reviewed = { rating: { $gt: 0 }, numReviews: { $gt: 0 } };
  const kinds = Object.keys(EXPLORE_LABELS);
  const facet = {
    counts: [{ $group: { _id: '$kind', total: { $sum: 1 } } }],
    reviewedCount: [{ $match: reviewed }, { $count: 'total' }],
    topRated: [{ $match: reviewed }, { $sort: sort }, { $limit: limit }, ...exploreCityStages()],
  };
  for (const kind of kinds) {
    facet[kind] = [{ $match: { kind } }, { $sort: sort }, { $limit: limit }, ...exploreCityStages()];
  }
  const [result = {}] = await sources[0].Model.aggregate([
    ...unionExploreSources(sources), { $facet: facet },
  ]);
  const counts = Object.fromEntries((result.counts ?? []).map((row) => [row._id, row.total]));
  const browsePath = (kind = 'all', mode = 'recommended') => {
    const params = new URLSearchParams({ sort: mode });
    if (kind !== 'all') params.set('type', kind);
    if (cityId) params.set('city', String(cityId));
    return `/places?${params}`;
  };
  const categories = kinds.map((kind) => ({ kind, label: EXPLORE_LABELS[kind], total: counts[kind] ?? 0, browsePath: browsePath(kind) }));
  res.json({
    selectedCity,
    limit,
    totals: { places: categories.reduce((sum, category) => sum + category.total, 0), reviewedPlaces: result.reviewedCount?.[0]?.total ?? 0 },
    categories,
    topRated: { total: result.reviewedCount?.[0]?.total ?? 0, places: result.topRated ?? [], browsePath: browsePath('all', 'rating_desc') },
    sections: categories.map((category) => ({ ...category, places: result[category.kind] ?? [] })),
  });
});

export { getExploreHome };
