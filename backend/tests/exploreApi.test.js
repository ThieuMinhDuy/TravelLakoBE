import assert from 'node:assert/strict';
import { before, after, afterEach, mock, test } from 'node:test';
import express from 'express';
import exploreRoutes from '../routes/customer/exploreRoutes.js';
import Hotel from '../models/hotelModel.js';
import Attraction from '../models/attractionModel.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import swaggerSpec from '../docs/swagger.js';

let server;
let base;
before(async () => {
  const app = express();
  app.use('/api/explore', exploreRoutes);
  app.use(errorHandler);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = `http://127.0.0.1:${server.address().port}/api/explore/places`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); });
afterEach(() => mock.restoreAll());
const get = async (path) => {
  const response = await fetch(base + path);
  return { status: response.status, body: await response.json() };
};

test('Explore sorts prices before paging and places unknown prices last without excluding them', async () => {
  let stages;
  mock.method(Hotel, 'aggregate', async (pipeline) => {
    stages = pipeline;
    return [{ metadata: [{ total: 30 }], places: [{ _id: 'h', kind: 'hotel', pricePerNight: 100 }] }];
  });
  const { status, body } = await get('/hotel?sort=price_asc&page=2&limit=6&minPrice=0');
  assert.equal(status, 200);
  assert.equal(body.total, 30);
  assert.equal(body.page, 2);
  assert.equal(body.totalPages, 5);
  assert.deepEqual(stages[0].$match.pricePerNight, { $gte: 0 });
  assert.ok(stages.some((stage) => stage.$set?._priceUnavailable));
  const page = stages.at(-1).$facet.places;
  assert.deepEqual(page.slice(0, 3), [
    { $sort: { _priceUnavailable: 1, pricePerNight: 1, _id: 1, kind: 1 } }, { $skip: 6 }, { $limit: 6 },
  ]);
  assert.deepEqual(page.at(-1), { $unset: '_priceUnavailable' });
});

test('Explore all ranks the four sources as one list, with city applied in every branch', async () => {
  let stages;
  mock.method(Attraction, 'aggregate', async (pipeline) => {
    stages = pipeline;
    return [{ metadata: [], places: [] }];
  });
  const city = '507f1f77bcf86cd799439011';
  const { status, body } = await get(`/all?city=${city}&sort=rating_desc`);
  assert.equal(status, 200);
  assert.equal(body.limit, 12);
  assert.equal(body.total, 0);
  const branches = [stages, ...stages.filter((stage) => stage.$unionWith).map((stage) => stage.$unionWith.pipeline)];
  assert.equal(branches.length, 4);
  for (const branch of branches) assert.equal(branch[0].$match.city.toHexString(), city);
  assert.deepEqual(stages.at(-1).$facet.places[0].$sort, { rating: -1, numReviews: -1, name: 1, _id: 1, kind: 1 });
});

test('Explore rejects unsafe sorting, unknown types and price sorting across mixed types before database access', async () => {
  mock.method(console, 'error', () => {});
  const query = mock.method(Attraction, 'aggregate', () => { throw new Error('must not query'); });
  for (const path of ['/all?sort=price_asc', '/all?sort=price_desc', '/all?sort=rating_desc&sort=price_asc', '/bad', '/all?sort=unknown']) {
    assert.equal((await get(path)).status, 400, path);
  }
  assert.equal(query.mock.callCount(), 0);
});

test('Explore Swagger exposes the dedicated namespace and all sorting modes', () => {
  const operation = swaggerSpec.paths['/explore/places/{type}'].get;
  assert.deepEqual(operation.parameters.find((param) => param.name === 'sort').schema.enum,
    ['recommended', 'rating_desc', 'reviews_desc', 'price_asc', 'price_desc']);
  assert.ok(swaggerSpec.paths['/places/{type}']);
  assert.ok(swaggerSpec.paths['/places/search']);
});

test('Explore detail returns original data with derived price and map metadata without writing', async () => {
  const place = {
    _id: '507f1f77bcf86cd799439011', name: 'Khách sạn', pricePerNight: 900000,
    coordinates: { lat: 16, lng: 108 }, city: { _id: 'city-1', name: 'Đà Nẵng' },
  };
  mock.method(Hotel, 'findById', () => ({ populate: () => ({ lean: async () => place }) }));
  const write = mock.method(Hotel, 'findByIdAndUpdate', () => { throw new Error('must not write'); });
  const { status, body } = await get(`/hotel/${place._id}`);
  assert.equal(status, 200);
  assert.deepEqual(body.place, { ...place, kind: 'hotel' });
  assert.equal(body.presentation.price.amount, 900000);
  assert.equal(body.presentation.price.unit, 'night');
  assert.equal(body.presentation.sharePath, `/places/hotel/${place._id}`);
  assert.equal(new URL(body.presentation.directionsUrl).searchParams.get('destination'), '16,108');
  assert.equal(write.mock.callCount(), 0);
});

test('Explore detail rejects invalid types and preserves PLACE_NOT_FOUND for missing records', async () => {
  mock.method(console, 'error', () => {});
  assert.equal((await get('/all/507f1f77bcf86cd799439011')).status, 400);
  const invalid = await get('/hotel/invalid');
  assert.equal(invalid.status, 404);
  assert.equal(invalid.body.code, 'PLACE_NOT_FOUND');
  mock.method(Hotel, 'findById', () => ({ populate: () => ({ lean: async () => null }) }));
  assert.equal((await get('/hotel/507f1f77bcf86cd799439011')).status, 404);
});

test('Explore separates community score thresholds from hotel stars in every source before counting', async () => {
  let stages;
  mock.method(Attraction, 'aggregate', async (pipeline) => { stages = pipeline; return [{ metadata: [], places: [] }]; });
  const { status } = await get('/all?minRating=4.5&stars=3');
  assert.equal(status, 200);
  const branches = [stages, ...stages.filter((stage) => stage.$unionWith).map((stage) => stage.$unionWith.pipeline)];
  for (const branch of branches) {
    assert.deepEqual(branch[0].$match.rating, { $gte: 4.5 });
    assert.equal(branch[0].$match.stars, branch[1].$set.kind === 'hotel' ? 3 : undefined);
  }
});

test('Explore rejects invalid review-score thresholds without querying the database', async () => {
  mock.method(console, 'error', () => {});
  const aggregate = mock.method(Attraction, 'aggregate', () => { throw new Error('must not query'); });
  for (const value of ['-1', '6', 'abc', '', 'Infinity']) assert.equal((await get(`/all?minRating=${value}`)).status, 400);
  assert.equal((await get('/all?minRating=4&minRating=5')).status, 400);
  assert.equal(aggregate.mock.callCount(), 0);
});

test('Explore returns effective filter values and valid sort options for filter chips', async () => {
  mock.method(Hotel, 'aggregate', async () => [{ metadata: [], places: [] }]);
  const { body } = await get('/hotel?search=%20Khach%20san%20&minPrice=0&maxPrice=1000000&stars=4&minRating=4.5&sort=price_asc&ignored=x');
  assert.equal(body.sort, 'price_asc');
  assert.deepEqual(body.appliedFilters, { type: 'hotel', search: 'Khach san', minPrice: 0, maxPrice: 1000000, stars: 4, minRating: 4.5 });
  assert.ok(body.availableSorts.some((option) => option.value === 'price_asc'));
  assert.equal(body.appliedFilters.ignored, undefined);

  mock.method(Attraction, 'aggregate', async () => [{ metadata: [], places: [] }]);
  const all = await get('/all?minPrice=0');
  assert.equal(all.body.sort, 'recommended');
  assert.ok(all.body.availableSorts.every((option) => !option.value.startsWith('price_')));
});

test('Explore handoff Swagger documents home, details, minRating and frontend metadata', () => {
  const home = swaggerSpec.paths['/explore/home'].get;
  assert.equal(home.parameters.find((param) => param.name === 'limit').schema.maximum, 12);
  const details = swaggerSpec.paths['/explore/places/{type}/{id}'].get.responses['200'].content['application/json'].schema;
  assert.equal(details.properties.presentation.$ref, '#/components/schemas/ExplorePresentation');
  const directory = swaggerSpec.paths['/explore/places/{type}'].get;
  assert.ok(directory.parameters.some((param) => param.name === 'minRating'));
  assert.equal(directory.responses['200'].content['application/json'].schema.$ref, '#/components/schemas/ExplorePlacePage');
  assert.ok(swaggerSpec.components.schemas.ExplorePresentation.properties.sharePath);
});
