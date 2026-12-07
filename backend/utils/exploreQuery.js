import City from '../models/cityModel.js';
import { PLACE_TYPES, getPlaceModel } from './placeTypes.js';
import { buildPlaceFilter } from './placeFilters.js';
import { parseExploreMinRating } from './exploreFilters.js';

/** Shared only inside Explore so the home feed and directory use the same city/type rules. */
export const exploreSources = (kind, params = {}) => {
  const minRating = parseExploreMinRating(params.minRating);
  return (kind === 'all' ? PLACE_TYPES : [kind]).map((name) => {
    const Model = getPlaceModel(name);
    return {
      Model,
      coll: Model.collection.name,
      pipeline: [
        { $match: {
          ...buildPlaceFilter(name, params, { allTypes: kind === 'all' }),
          ...(minRating !== undefined && { rating: { $gte: minRating } }),
        } },
        { $set: { kind: name.toLowerCase() } },
      ],
    };
  });
};

export const unionExploreSources = (sources) => [
  ...sources[0].pipeline,
  ...sources.slice(1).map(({ coll, pipeline }) => ({ $unionWith: { coll, pipeline } })),
];

export const exploreCityStages = () => [
  { $lookup: { from: City.collection.name, localField: 'city', foreignField: '_id', as: 'city' } },
  { $unwind: { path: '$city', preserveNullAndEmptyArrays: true } },
  { $set: { city: { $cond: [
    { $ifNull: ['$city._id', false] }, { _id: '$city._id', name: '$city.name' }, null,
  ] } } },
];
