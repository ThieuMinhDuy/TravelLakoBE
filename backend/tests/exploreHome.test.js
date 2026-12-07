import assert from 'node:assert/strict';
import { before, after, afterEach, mock, test } from 'node:test';
import express from 'express';
import exploreRoutes from '../routes/customer/exploreRoutes.js';
import Attraction from '../models/attractionModel.js';
import City from '../models/cityModel.js';
import { errorHandler } from '../middleware/errorMiddleware.js';

let server;
let base;
before(async () => {
  const app = express();
  app.use('/api/explore', exploreRoutes);
  app.use(errorHandler);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = `http://127.0.0.1:${server.address().port}/api/explore/home`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); });
afterEach(() => mock.restoreAll());
const get = async (query = '') => {
  const response = await fetch(base + query);
  return { status: response.status, body: await response.json() };
};

test('home feed returns category counts, ranked sections and only genuinely reviewed top-rated places', async () => {
  let pipeline;
  const place = { _id: 'h1', kind: 'hotel', name: 'Khách sạn', rating: 4.5, numReviews: 2 };
  mock.method(Attraction, 'aggregate', async (stages) => {
    pipeline = stages;
    return [{ counts: [{ _id: 'hotel', total: 10 }, { _id: 'cafe', total: 3 }], reviewedCount: [{ total: 2 }], topRated: [place], hotel: [place] }];
  });
  const { status, body } = await get('?limit=4');
  assert.equal(status, 200);
  assert.equal(body.selectedCity, null);
  assert.deepEqual(body.totals, { places: 13, reviewedPlaces: 2 });
  assert.equal(body.sections.length, 4);
  assert.deepEqual(body.sections.find((section) => section.kind === 'hotel').places, [place]);
  assert.equal(body.categories.find((category) => category.kind === 'attraction').total, 0);
  const facet = pipeline.at(-1).$facet;
  assert.deepEqual(facet.topRated[0], { $match: { rating: { $gt: 0 }, numReviews: { $gt: 0 } } });
  for (const name of ['topRated', 'hotel', 'cafe', 'restaurant', 'attraction']) {
    assert.equal(facet[name][2].$limit, 4);
  }
});

test('home city context scopes all four collections and browse links to the selected city', async () => {
  const city = { _id: '507f1f77bcf86cd799439011', name: 'Đà Nẵng' };
  let stages;
  mock.method(City, 'findById', () => ({ select: () => ({ lean: async () => city }) }));
  mock.method(Attraction, 'aggregate', async (pipeline) => { stages = pipeline; return [{ counts: [] }]; });
  const { status, body } = await get(`?city=${city._id}`);
  assert.equal(status, 200);
  assert.deepEqual(body.selectedCity, city);
  const branches = [stages, ...stages.filter((stage) => stage.$unionWith).map((stage) => stage.$unionWith.pipeline)];
  for (const branch of branches) assert.equal(branch[0].$match.city.toHexString(), city._id);
  for (const category of body.categories) {
    const params = new URL(category.browsePath, 'https://example.test').searchParams;
    assert.equal(params.get('city'), city._id);
    assert.equal(params.get('type'), category.kind);
  }
});

test('home empty data stays empty and never invents review or price information', async () => {
  mock.method(Attraction, 'aggregate', async () => [{ counts: [], topRated: [] }]);
  const { body } = await get();
  assert.deepEqual(body.totals, { places: 0, reviewedPlaces: 0 });
  assert.deepEqual(body.topRated.places, []);
  assert.ok(body.sections.every((section) => section.total === 0 && section.places.length === 0));
});

test('home rejects invalid city, missing city and excessive section sizes', async () => {
  mock.method(console, 'error', () => {});
  mock.method(City, 'findById', () => ({ select: () => ({ lean: async () => null }) }));
  for (const query of ['?limit=13', '?limit=0', '?city=bad']) assert.equal((await get(query)).status, 400);
  const missing = await get('?city=507f1f77bcf86cd799439011');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'CITY_NOT_FOUND');
});
