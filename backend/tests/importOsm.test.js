import test from 'node:test';
import assert from 'node:assert/strict';
import { geocodeCity, queryOverpass, queryPhotonPlaces } from '../utils/osm.js';
import { getVietnamCityCoords } from '../utils/vietnamCityCoords.js';

const withMockFetch = async (mockFn, run) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFn;
  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
};

test('getVietnamCityCoords matches Vietnamese city names regardless of accents or case', () => {
  const daLat = getVietnamCityCoords('Đà Lạt');
  const daLatAscii = getVietnamCityCoords('  da lat ');
  assert.ok(daLat && Number.isFinite(daLat.lat) && Number.isFinite(daLat.lng));
  assert.deepEqual(daLat, daLatAscii);
  assert.equal(getVietnamCityCoords('Unknown Wonderland City'), null);
});

test('geocodeCity returns cached coordinates for Vietnam cities without calling fetch', async () => {
  let called = 0;
  await withMockFetch(
    async () => {
      called++;
      throw new Error('fetch should not be called');
    },
    async () => {
      const coords = await geocodeCity('Đà Lạt');
      assert.deepEqual(coords, getVietnamCityCoords('Đà Lạt'));
      assert.equal(called, 0);
    },
  );
});

test('geocodeCity falls back to Photon when Nominatim fails with 429', async () => {
  const urls = [];
  await withMockFetch(
    async (url) => {
      urls.push(String(url));
      if (String(url).includes('nominatim.openstreetmap.org')) {
        return new Response('Too Many Requests', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          features: [
            {
              geometry: { coordinates: [106.7, 10.78] },
              properties: { countrycode: 'VN', name: 'Thủ Đức' },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
    async () => {
      const coords = await geocodeCity('Thủ Đức');
      assert.deepEqual(coords, { lat: 10.78, lng: 106.7 });
      assert.equal(urls.length, 2);
      assert.ok(urls[0].includes('nominatim.openstreetmap.org'));
      assert.ok(urls[1].includes('photon.komoot.io'));
    },
  );
});

test('queryOverpass fails fast when all mirrors return 502 or non-JSON HTML', async () => {
  const t0 = Date.now();
  await withMockFetch(
    async (url) => {
      if (String(url).includes('private.coffee')) {
        return new Response('<html><body>Busy</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      return new Response('Bad Gateway', { status: 502 });
    },
    async () => {
      await assert.rejects(
        () =>
          queryOverpass('[out:json];node(1,1,2,2);out;', {
            mirrors: ['https://a.example/api', 'https://private.coffee/api'],
            deadlineMs: 10000,
            maxAttempts: 2,
            retryDelayMs: 50,
            maxRetryDelayMs: 50,
          }),
        (err) => err?.status === 503 && err?.code === 'OSM_UNAVAILABLE',
      );
      assert.ok(Date.now() - t0 < 2000, 'Expected fail-fast before deadline');
    },
  );
});

test('queryPhotonPlaces normalizes GeoJSON features into Overpass-compatible elements and filters out-of-bounds', async () => {
  await withMockFetch(
    async (url) => {
      const q = new URL(String(url)).searchParams.get('q');
      const featuresByQuery = {
        hotel: [
          {
            geometry: { coordinates: [108.45, 11.94] },
            properties: {
              osm_id: 101,
              osm_key: 'tourism',
              osm_value: 'hotel',
              name: 'Dalat Palace',
              street: 'Trần Phú',
              housenumber: '12',
            },
          },
          {
            // Out of bounds (> 0.05 deg away)
            geometry: { coordinates: [109.0, 12.5] },
            properties: { osm_id: 102, osm_key: 'tourism', osm_value: 'hotel', name: 'Far Hotel' },
          },
        ],
        restaurant: [
          {
            geometry: { coordinates: [108.46, 11.95] },
            properties: { osm_id: 201, osm_key: 'amenity', osm_value: 'restaurant', name: 'Quán Ngon' },
          },
        ],
        cafe: [],
        attraction: [],
        museum: [],
        viewpoint: [],
      };
      return new Response(JSON.stringify({ features: featuresByQuery[q] || [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
    async () => {
      const elements = await queryPhotonPlaces({ lat: 11.9404, lng: 108.4583 }, 10);
      assert.equal(elements.length, 2);
      assert.deepEqual(elements[0], {
        type: 'node',
        id: 101,
        lat: 11.94,
        lon: 108.45,
        tags: {
          name: 'Dalat Palace',
          'addr:street': 'Trần Phú',
          'addr:housenumber': '12',
          tourism: 'hotel',
        },
      });
      assert.equal(elements[1].tags.amenity, 'restaurant');
    },
  );
});
