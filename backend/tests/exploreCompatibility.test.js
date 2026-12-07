import assert from 'node:assert/strict';
import { before, after, afterEach, mock, test } from 'node:test';
import express from 'express';
import exploreRoutes from '../routes/customer/exploreRoutes.js';
import placeRoutes from '../routes/customer/placeRoutes.js';
import cityRoutes from '../routes/customer/cityRoutes.js';
import reviewRoutes from '../routes/customer/reviewRoutes.js';
import favoriteRoutes from '../routes/customer/favoriteRoutes.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import City from '../models/cityModel.js';
import Hotel from '../models/hotelModel.js';
import Attraction from '../models/attractionModel.js';
import Restaurant from '../models/restaurantModel.js';
import Cafe from '../models/cafeModel.js';

let server;
let base;
before(async () => {
  const app = express();
  app.use('/api/explore', exploreRoutes);
  app.use('/api/places', placeRoutes);
  app.use('/api/cities', cityRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/favorites', favoriteRoutes);
  app.use(errorHandler);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); });
afterEach(() => mock.restoreAll());
const get = async (path) => {
  const response = await fetch(base + path);
  return { status: response.status, body: await response.json() };
};

test('mounting Explore retains the old list response, ignores new sorting there and does not add limits', async () => {
  let query;
  const rows = [{ _id: 'hotel-1', name: 'Original hotel', pricePerNight: 100 }];
  mock.method(Hotel.Query.prototype, 'exec', async function () { query = this; return rows; });
  const { status, body } = await get('/places/hotel?sort=price_desc');
  assert.equal(status, 200);
  assert.deepEqual(body, { total: 1, places: rows });
  assert.deepEqual(query.getOptions(), {});
  assert.equal(query.mongooseOptions().lean, undefined);
});

test('mounting Explore retains the old detail shape for existing card and profile links', async () => {
  const place = { _id: '507f1f77bcf86cd799439011', name: 'Original hotel', city: { name: 'Hà Nội' } };
  mock.method(Hotel, 'findById', () => ({ populate: async () => place }));
  const { status, body } = await get(`/places/hotel/${place._id}`);
  assert.equal(status, 200);
  assert.deepEqual(body, place);
  assert.equal(body.presentation, undefined);
});

test('mounting Explore retains grouped global search used by Profile', async () => {
  for (const Model of [Attraction, Hotel, Restaurant, Cafe]) {
    mock.method(Model.Query.prototype, 'exec', async () => []);
  }
  const { status, body } = await get('/places/search?q=test');
  assert.equal(status, 200);
  assert.deepEqual(body, { attractions: [], hotels: [], restaurants: [], cafes: [] });
});

test('mounting Explore retains the public city envelope and private review/favorite guards', async () => {
  const cities = [{ _id: 'city-1', name: 'Đà Nẵng' }];
  mock.method(City, 'find', async () => cities);
  assert.deepEqual((await get('/cities')).body, { total: 1, cities });
  mock.method(console, 'error', () => {});
  for (const path of ['/reviews/me', '/favorites']) {
    const { status, body } = await get(path);
    assert.equal(status, 401, path);
    assert.equal(body.code, 'AUTH_REQUIRED', path);
  }
});

test('Explore defines only read operations and no new place storage fields', () => {
  const routes = exploreRoutes.stack.filter((layer) => layer.route).map((layer) => layer.route);
  assert.ok(routes.length >= 3);
  for (const route of routes) assert.deepEqual(Object.keys(route.methods), ['get']);
  for (const Model of [Attraction, Hotel, Restaurant, Cafe]) {
    for (const field of ['_priceUnavailable', 'presentation', 'directionsUrl', 'sharePath']) {
      assert.equal(Model.schema.path(field), undefined);
    }
  }
});
