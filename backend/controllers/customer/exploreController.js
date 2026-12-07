import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import { getPlaceModel, matchPlaceType, INVALID_PLACE_TYPE_MESSAGE, PLACE_NOT_FOUND_MESSAGE } from '../../utils/placeTypes.js';
import { getExploreSort } from '../../utils/exploreSort.js';
import { parsePagination, paginationMetadata } from '../../utils/pagination.js';
import { HttpError, ERROR_CODES } from '../../utils/httpError.js';
import { exploreSources, unionExploreSources, exploreCityStages } from '../../utils/exploreQuery.js';
import { explorePresentation } from '../../utils/explorePresentation.js';
import { exploreFilterMetadata } from '../../utils/exploreFilters.js';

// Read-only Explore endpoint: no changes to schemas or existing places/profile/trip APIs.
const getExplorePlaces = asyncHandler(async (req, res) => {
  const type = req.params.type;
  const matched = matchPlaceType(type);
  if (type !== 'all' && !matched) {
    throw new HttpError(400, INVALID_PLACE_TYPE_MESSAGE, ERROR_CODES.INVALID_PLACE_TYPE);
  }
  const kind = matched?.toLowerCase() ?? 'all';
  const pagination = parsePagination(req.query, { required: true });
  const sort = { ...getExploreSort(req.query.sort, kind), kind: 1 };
  const sources = exploreSources(kind, req.query);
  const priceField = Object.keys(sort).find((key) => ['price', 'pricePerNight', 'admissionFee'].includes(key));
  const priceStages = priceField ? [{ $set: { _priceUnavailable: { $cond: [
    { $and: [{ $isNumber: `$${priceField}` }, { $gte: [`$${priceField}`, 0] }] }, 0, 1,
  ] } } }] : [];
  const pipeline = [
    ...unionExploreSources(sources),
    ...priceStages,
    { $facet: {
      metadata: [{ $count: 'total' }],
      places: [
        { $sort: priceField ? { _priceUnavailable: 1, ...sort } : sort },
        { $skip: pagination.skip },
        { $limit: pagination.limit },
        ...exploreCityStages(),
        { $unset: '_priceUnavailable' },
      ],
    } },
  ];
  const [result] = await sources[0].Model.aggregate(pipeline);
  const total = result?.metadata[0]?.total ?? 0;
  res.json({
    total, places: result?.places ?? [], ...paginationMetadata(total, pagination),
    ...exploreFilterMetadata(kind, req.query),
  });
});

const getExplorePlace = asyncHandler(async (req, res) => {
  const matched = matchPlaceType(req.params.type);
  if (!matched) throw new HttpError(400, INVALID_PLACE_TYPE_MESSAGE, ERROR_CODES.INVALID_PLACE_TYPE);
  const Model = getPlaceModel(matched);
  const place = mongoose.isValidObjectId(req.params.id)
    ? await Model.findById(req.params.id).populate('city', 'name image coordinates').lean()
    : null;
  if (!place) throw new HttpError(404, PLACE_NOT_FOUND_MESSAGE, ERROR_CODES.PLACE_NOT_FOUND);
  const kind = matched.toLowerCase();
  res.json({ place: { ...place, kind }, presentation: explorePresentation(kind, place) });
});

export { getExplorePlaces, getExplorePlace };
