import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeReviewRating } from '../utils/reviewValidation.js';

test('review ratings accept all five integer stars and legacy numeric strings', () => {
  for (let star = 1; star <= 5; star += 1) {
    assert.equal(normalizeReviewRating(star), star);
    assert.equal(normalizeReviewRating(String(star)), star);
    assert.equal(normalizeReviewRating(` ${star} `), star);
  }
});

test('review ratings reject fractional, out-of-range and non-finite numbers', () => {
  for (const rating of [0, -1, 6, 1.5, 3.5, NaN, Infinity, -Infinity, '3.5', '6', 'abc']) {
    assert.throws(() => normalizeReviewRating(rating), { status: 400, code: 'VALIDATION_ERROR' });
  }
});

test('review ratings do not coerce booleans, objects or arrays into valid stars', () => {
  for (const rating of [true, false, [5], ['5'], {}, { valueOf: () => 5 }, ' ']) {
    assert.throws(() => normalizeReviewRating(rating), { status: 400, code: 'VALIDATION_ERROR' });
  }
});

test('missing review ratings retain the existing missing-fields error code', () => {
  for (const rating of [undefined, null, '']) {
    assert.throws(() => normalizeReviewRating(rating), { status: 400, code: 'MISSING_FIELDS' });
  }
});
