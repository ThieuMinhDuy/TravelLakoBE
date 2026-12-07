import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_REVIEW_COMMENT_LENGTH, normalizeReviewRating, normalizeReviewComment } from '../utils/reviewValidation.js';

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

test('review comments trim outer whitespace and preserve Vietnamese text and line breaks', () => {
  assert.equal(normalizeReviewComment(' \n Cà phê ngon!\nKhông gian  đẹp. \t '), 'Cà phê ngon!\nKhông gian  đẹp.');
  assert.equal(normalizeReviewComment('  5/5 😊  '), '5/5 😊');
});

test('review comments reject whitespace-only content, including Unicode whitespace', () => {
  for (const comment of [' ', '\t\r\n', '\u00a0\u2003\u3000']) {
    assert.throws(() => normalizeReviewComment(comment), { status: 400, code: 'VALIDATION_ERROR' });
  }
});

test('review comments reject non-string input instead of casting it', () => {
  for (const comment of [123, true, [], ['great'], {}, { text: 'great' }]) {
    assert.throws(() => normalizeReviewComment(comment), { status: 400, code: 'VALIDATION_ERROR' });
  }
});

test('review comments allow exactly 2000 characters after trimming but reject longer content', () => {
  assert.equal(MAX_REVIEW_COMMENT_LENGTH, 2000);
  const boundary = 'a'.repeat(2000);
  assert.equal(normalizeReviewComment(`  ${boundary}\n`), boundary);
  assert.throws(() => normalizeReviewComment(`${boundary}b`), { status: 400, code: 'VALIDATION_ERROR' });
});

test('missing review comments retain the existing missing-fields error code', () => {
  for (const comment of [undefined, null, '']) {
    assert.throws(() => normalizeReviewComment(comment), { status: 400, code: 'MISSING_FIELDS' });
  }
});
