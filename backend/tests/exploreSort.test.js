import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getExploreSort } from '../utils/exploreSort.js';

test('Explore recommends by rating then review volume with a unique tie breaker', () => {
  assert.deepEqual(getExploreSort(), { rating: -1, numReviews: -1, name: 1, _id: 1 });
  assert.deepEqual(getExploreSort('reviews_desc'), { numReviews: -1, rating: -1, name: 1, _id: 1 });
});

test('Explore prices use the correct unit for all four place types', () => {
  for (const [kind, field] of [['hotel', 'pricePerNight'], ['attraction', 'admissionFee'], ['restaurant', 'price'], ['cafe', 'price']]) {
    assert.deepEqual(getExploreSort('price_asc', kind), { [field]: 1, _id: 1 });
    assert.deepEqual(getExploreSort('price_desc', kind), { [field]: -1, _id: 1 });
  }
});

test('Explore rejects arbitrary sort fields and mixed-unit price comparisons', () => {
  for (const value of ['', 'name', ['rating_desc'], { $where: 'bad' }]) {
    assert.throws(() => getExploreSort(value), { status: 400, code: 'VALIDATION_ERROR' });
  }
  assert.throws(() => getExploreSort('price_asc', 'all'), { status: 400 });
  assert.throws(() => getExploreSort('price_desc', 'all'), { status: 400 });
});
