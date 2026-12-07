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
