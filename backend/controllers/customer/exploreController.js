import asyncHandler from 'express-async-handler';
import City from '../../models/cityModel.js';
import { PLACE_TYPES, getPlaceModel, matchPlaceType, INVALID_PLACE_TYPE_MESSAGE } from '../../utils/placeTypes.js';
import { buildPlaceFilter } from '../../utils/placeFilters.js';
import { getExploreSort } from '../../utils/exploreSort.js';
import { parsePagination, paginationMetadata } from '../../utils/pagination.js';
import { HttpError, ERROR_CODES } from '../../utils/httpError.js';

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
  const sources = (kind === 'all' ? PLACE_TYPES : [matched]).map((name) => {
    const Model = getPlaceModel(name);
    return {
      Model,
      coll: Model.collection.name,
      pipeline: [
        { $match: buildPlaceFilter(name, req.query, { allTypes: kind === 'all' }) },
        { $set: { kind: name.toLowerCase() } },
      ],
    };
  });
  const priceField = Object.keys(sort).find((key) => ['price', 'pricePerNight', 'admissionFee'].includes(key));
  const priceStages = priceField ? [{ $set: { _priceUnavailable: { $cond: [
    { $and: [{ $isNumber: `$${priceField}` }, { $gte: [`$${priceField}`, 0] }] }, 0, 1,
  ] } } }] : [];
  const pipeline = [
    ...sources[0].pipeline,
    ...sources.slice(1).map(({ coll, pipeline: branch }) => ({ $unionWith: { coll, pipeline: branch } })),
    ...priceStages,
    { $facet: {
      metadata: [{ $count: 'total' }],
      places: [
        { $sort: priceField ? { _priceUnavailable: 1, ...sort } : sort },
        { $skip: pagination.skip },
        { $limit: pagination.limit },
        { $lookup: { from: City.collection.name, localField: 'city', foreignField: '_id', as: 'city' } },
        { $unwind: { path: '$city', preserveNullAndEmptyArrays: true } },
        { $set: { city: { $cond: [
          { $ifNull: ['$city._id', false] }, { _id: '$city._id', name: '$city.name' }, null,
        ] } } },
        { $unset: '_priceUnavailable' },
      ],
    } },
  ];
  const [result] = await sources[0].Model.aggregate(pipeline);
  const total = result?.metadata[0]?.total ?? 0;
  res.json({ total, places: result?.places ?? [], ...paginationMetadata(total, pagination) });
});

export { getExplorePlaces };
