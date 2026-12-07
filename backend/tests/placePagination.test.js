import assert from 'node:assert/strict';
import { after, afterEach, before, mock, test } from 'node:test';
import express from 'express';
import City from '../models/cityModel.js';
import Attraction from '../models/attractionModel.js';
import Hotel from '../models/hotelModel.js';
import Restaurant from '../models/restaurantModel.js';
import Cafe from '../models/cafeModel.js';
import placeRoutes from '../routes/customer/placeRoutes.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import { parsePagination, paginationMetadata } from '../utils/pagination.js';
import { buildPlaceFilter } from '../utils/placeFilters.js';
import swaggerSpec from '../docs/swagger.js';

const cityId = '507f1f77bcf86cd799439011';
let server;
let baseUrl;
before(async () => {
  const app = express();
  app.use('/api/places', placeRoutes);
  app.use(errorHandler);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/places`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); });
afterEach(() => mock.restoreAll());

const request = async (path) => {
  const response = await fetch(`${baseUrl}${path}`);
  return { status: response.status, body: await response.json() };
};

// Use actual Mongoose Query objects to test the filter/skip/limit sent to MongoDB.
// Only the database execution is stubbed; no external database or application server is contacted.
const stubList = (Model, rows, total) => {
  let captured;
  mock.method(Model.Query.prototype, 'exec', async function () {
    if (this.op === 'countDocuments') return total;
    captured = this;
    return rows;
  });
  return () => captured;
};

test('pagination is opt-in for existing clients and defaults to 12 when enabled', () => {
  assert.equal(parsePagination({}), null);
  assert.deepEqual(parsePagination({ page: '2' }), { page: 2, limit: 12, skip: 12 });
  assert.deepEqual(parsePagination({ limit: '5' }), { page: 1, limit: 5, skip: 0 });
  assert.deepEqual(parsePagination({}, { required: true }), { page: 1, limit: 12, skip: 0 });
  assert.equal(parsePagination({ limit: '100' }).limit, 100);
});

for (const query of [
  { page: '0' }, { page: '-1' }, { page: '1.5' }, { page: 'abc' }, { page: '' },
  { page: ['1', '2'] }, { page: { $gt: 0 } }, { limit: '0' }, { limit: '101' },
  { limit: 'Infinity' }, { page: '9007199254740991', limit: '100' },
]) {
  test(`reject invalid pagination: ${JSON.stringify(query)}`, () => {
    assert.throws(() => parsePagination(query), { status: 400, code: 'VALIDATION_ERROR' });
  });
}

test('empty results and out-of-range pages have explicit pagination metadata', () => {
  assert.deepEqual(paginationMetadata(0, { page: 1, limit: 12 }), {
    page: 1, limit: 12, totalPages: 0, hasNextPage: false, hasPreviousPage: false,
  });
  assert.deepEqual(paginationMetadata(25, { page: 5, limit: 12 }), {
    page: 5, limit: 12, totalPages: 3, hasNextPage: false, hasPreviousPage: true,
  });
});

test('price ranges retain zero and use the correct field for every type', () => {
  for (const [kind, field] of [['hotel', 'pricePerNight'], ['restaurant', 'price'], ['cafe', 'price']]) {
    assert.deepEqual(buildPlaceFilter(kind, { minPrice: '0', maxPrice: '100000' })[field], {
      $gte: 0, $lte: 100000,
    });
  }
  assert.deepEqual(buildPlaceFilter('attraction', { minFee: '0', maxFee: '50000' }).admissionFee, {
    $gte: 0, $lte: 50000,
  });
  assert.deepEqual(buildPlaceFilter('attraction', { minPrice: '100' }, { allTypes: true }).admissionFee, { $gte: 100 });
  assert.deepEqual(buildPlaceFilter('attraction', { minPrice: '100', maxFee: '0' }, { allTypes: true }).admissionFee, { $lte: 0 });
});

test('filters cast city for aggregation and escape regex punctuation', () => {
  const filter = buildPlaceFilter('restaurant', { city: cityId, search: ' Phở (Hà Nội).* ', cuisineType: 'Việt+' });
  assert.equal(filter.city.toHexString(), cityId);
  assert.deepEqual(filter.name, { $regex: 'Phở \\(Hà Nội\\)\\.\\*', $options: 'i' });
  assert.deepEqual(filter.cuisineType, { $regex: 'Việt\\+', $options: 'i' });
});

for (const query of [
  { city: 'invalid' }, { city: { $ne: '' } }, { minPrice: '-1' }, { minPrice: '' },
  { minPrice: 'NaN' }, { maxPrice: 'Infinity' }, { minPrice: '10', maxPrice: '5' },
  { stars: '6' }, { stars: '2.5' }, { search: ['one', 'two'] }, { search: 'a'.repeat(201) },
]) {
  test(`reject invalid hotel filters: ${JSON.stringify(query).slice(0, 100)}`, () => {
    assert.throws(() => buildPlaceFilter('hotel', query), { status: 400, code: 'VALIDATION_ERROR' });
  });
}

test('HTTP page 2 retains filtered total and applies skip/limit to the database query', async () => {
  const capture = stubList(Hotel, [{ _id: 'hotel-on-page-2', name: 'Hotel' }], 25);
  const { status, body } = await request(`/hotel?city=${cityId}&stars=4&minPrice=0&page=2&limit=12`);
  assert.equal(status, 200);
  assert.deepEqual(body, {
    total: 25, places: [{ _id: 'hotel-on-page-2', name: 'Hotel' }],
    page: 2, limit: 12, totalPages: 3, hasNextPage: true, hasPreviousPage: true,
  });
  const query = capture();
  assert.deepEqual(query.getOptions(), { sort: { _id: 1 }, skip: 12, limit: 12 });
  assert.equal(query.getFilter().city.toHexString(), cityId);
  assert.equal(query.getFilter().stars, 4);
  assert.deepEqual(query.getFilter().pricePerNight, { $gte: 0 });
});

test('HTTP out-of-range page returns an empty list while retaining total and requested page', async () => {
  stubList(Cafe, [], 3);
  const { body } = await request('/cafe?page=99&limit=12');
  assert.deepEqual(body, {
    total: 3, places: [], page: 99, limit: 12, totalPages: 1,
    hasNextPage: false, hasPreviousPage: true,
  });
});

test('legacy HTTP requests retain the full list envelope without pagination fields', async () => {
  const capture = stubList(Restaurant, [{ _id: 'restaurant-1' }, { _id: 'restaurant-2' }], 2);
  const { status, body } = await request('/restaurant');
  assert.equal(status, 200);
  assert.deepEqual(body, { total: 2, places: [{ _id: 'restaurant-1' }, { _id: 'restaurant-2' }] });
  assert.equal(capture().getOptions().limit, undefined);
});

test('legacy filters retain their original semantics without paginated validation or sorting', async () => {
  const capture = stubList(Hotel, [], 0);
  const { status, body } = await request('/hotel?city=legacy-id&stars=&minPrice=&search=%20Hotel%20');
  assert.equal(status, 200);
  assert.deepEqual(body, { total: 0, places: [] });
  assert.deepEqual(capture().getFilter(), {
    city: 'legacy-id', name: { $regex: ' Hotel ', $options: 'i' },
  });
  assert.deepEqual(capture().getOptions(), {});
  assert.equal(capture().mongooseOptions().lean, undefined);
});

test('combined HTTP list paginates after merging all sources and retains each item kind', async () => {
  let pipeline;
  mock.method(Attraction, 'aggregate', async (stages) => {
    pipeline = stages;
    return [{ metadata: [{ total: 29 }], places: [{ _id: 'h1', kind: 'hotel', city: { _id: cityId, name: 'Hà Nội' } }] }];
  });
  const { status, body } = await request(`/all?city=${cityId}&minPrice=0&maxPrice=100000&stars=4&page=2&limit=12`);
  assert.equal(status, 200);
  assert.equal(body.total, 29);
  assert.equal(body.totalPages, 3);
  assert.equal(body.places[0].kind, 'hotel');
  assert.equal(body.page, 2);
  const unions = pipeline.filter((stage) => stage.$unionWith).map((stage) => stage.$unionWith);
  assert.deepEqual(unions.map((branch) => branch.coll), [Hotel, Restaurant, Cafe].map((Model) => Model.collection.name));
  const branches = [pipeline.slice(0, 2), ...unions.map((branch) => branch.pipeline)];
  const fields = ['admissionFee', 'pricePerNight', 'price', 'price'];
  branches.forEach((branch, index) => {
    assert.equal(branch[0].$match.city.toHexString(), cityId);
    assert.deepEqual(branch[0].$match[fields[index]], { $gte: 0, $lte: 100000 });
    assert.equal(branch[0].$match.stars, index === 1 ? 4 : undefined);
    assert.ok(branch.every((stage) => !stage.$skip && !stage.$limit));
  });
  const facet = pipeline.at(-1).$facet;
  assert.deepEqual(facet.metadata, [{ $count: 'total' }]);
  assert.deepEqual(facet.places.slice(0, 3), [{ $sort: { _id: 1, kind: 1 } }, { $skip: 12 }, { $limit: 12 }]);
  assert.equal(facet.places[3].$lookup.from, City.collection.name);
});

test('combined list defaults to page 1 and an empty total has zero totalPages', async () => {
  mock.method(Attraction, 'aggregate', async () => [{ metadata: [], places: [] }]);
  const { status, body } = await request('/all');
  assert.equal(status, 200);
  assert.deepEqual(body, {
    total: 0, places: [], page: 1, limit: 12, totalPages: 0,
    hasNextPage: false, hasPreviousPage: false,
  });
});

test('HTTP validation returns 400 before querying MongoDB, including repeated params', async () => {
  mock.method(console, 'error', () => {});
  const find = mock.method(Hotel, 'find', () => { throw new Error('must not query database'); });
  const aggregate = mock.method(Attraction, 'aggregate', () => { throw new Error('must not aggregate'); });
  for (const path of ['/hotel?page=0', '/hotel?page=1&page=2', '/hotel?page=1&stars=abc', '/all?limit=101', '/all?minPrice=20&maxPrice=10']) {
    const { status, body } = await request(path);
    assert.equal(status, 400, path);
    assert.equal(body.code, 'VALIDATION_ERROR', path);
  }
  assert.equal(find.mock.callCount(), 0);
  assert.equal(aggregate.mock.callCount(), 0);
});

test('global search keeps its existing route and grouped response', async () => {
  for (const Model of [Attraction, Hotel, Restaurant, Cafe]) stubList(Model, [], 0);
  const { status, body } = await request('/search?q=test');
  assert.equal(status, 200);
  assert.deepEqual(body, { attractions: [], hotels: [], restaurants: [], cafes: [] });
});

test('Swagger exposes pagination for both endpoints without duplicate query parameters', () => {
  for (const path of ['/places/all', '/places/{type}']) {
    const params = swaggerSpec.paths[path].get.parameters;
    assert.ok(params.some((param) => param.$ref === '#/components/parameters/PlacePage'));
    assert.ok(params.some((param) => param.$ref === '#/components/parameters/PlaceLimit'));
    const named = params.filter((param) => param.name).map((param) => `${param.in}:${param.name}`);
    assert.equal(new Set(named).size, named.length);
  }
});
