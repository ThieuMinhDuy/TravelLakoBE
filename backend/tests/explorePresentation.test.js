import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explorePresentation } from '../utils/explorePresentation.js';

test('detail price metadata distinguishes ticket, nightly and reference costs without inventing prices', () => {
  for (const [kind, field, unit] of [['hotel', 'pricePerNight', 'night'], ['attraction', 'admissionFee', 'ticket'], ['cafe', 'price', 'reference'], ['restaurant', 'price', 'reference']]) {
    const result = explorePresentation(kind, { _id: 'p', [field]: 50000 });
    assert.equal(result.price.amount, 50000);
    assert.equal(result.price.unit, unit);
    assert.equal(result.price.currency, 'VND');
    assert.equal(explorePresentation(kind, { _id: 'p', [field]: 0 }).price.isFree, true);
    for (const value of [undefined, null, -1, Infinity, '50000']) {
      const price = explorePresentation(kind, { _id: 'p', [field]: value }).price;
      assert.equal(price.amount, null);
      assert.equal(price.isFree, false);
    }
  }
});

test('map links support zero coordinates and do not set the user origin', () => {
  const result = explorePresentation('cafe', { _id: 'p', coordinates: { lat: 0, lng: 0 } });
  const directions = new URL(result.directionsUrl);
  assert.equal(directions.origin, 'https://www.google.com');
  assert.equal(directions.searchParams.get('destination'), '0,0');
  assert.equal(directions.searchParams.has('origin'), false);
});

test('invalid coordinates use a safely encoded address or no map when location is missing', () => {
  const result = explorePresentation('hotel', { _id: 'p', coordinates: { lat: 100, lng: 108 }, address: 'Đà Nẵng & Hội An' });
  assert.equal(new URL(result.mapUrl).searchParams.get('query'), 'Đà Nẵng & Hội An');
  assert.equal(explorePresentation('hotel', { _id: 'p' }).directionsUrl, null);
  assert.equal(explorePresentation('hotel', { _id: 'p', coordinates: { lat: '16', lng: 108 } }).mapUrl, null);
});

test('share and browse links stay relative to the FE host and preserve city context', () => {
  const result = explorePresentation('hotel', { _id: 'p/?x', city: { _id: 'city-1', name: 'Hà Nội' } });
  assert.equal(result.sharePath, '/places/hotel/p%2F%3Fx');
  assert.equal(new URL(result.browsePath, 'https://example.test').searchParams.get('city'), 'city-1');
});
