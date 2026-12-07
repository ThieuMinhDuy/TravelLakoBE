import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import reviewRoutes from '../routes/customer/reviewRoutes.js';
import User from '../models/userModel.js';
import Hotel from '../models/hotelModel.js';
import Review from '../models/reviewModel.js';
import { errorHandler } from '../middleware/errorMiddleware.js';

const userId = '507f1f77bcf86cd799439011';
const placeId = '507f191e810c19729de860ea';
const testSecret = 'review-validation-tests-only';
const originalSecret = process.env.JWT_SECRET;
const validBody = { itemType: 'Hotel', itemId: placeId, rating: 5, comment: 'Khách sạn tốt' };
let server;
let baseUrl;
let token;

before(async () => {
  process.env.JWT_SECRET = testSecret;
  token = jwt.sign({ userId }, testSecret, { expiresIn: '5m' });
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/reviews', reviewRoutes);
  app.use(errorHandler);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/reviews`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

beforeEach(() => {
  mock.method(console, 'error', () => {});
  mock.method(User, 'findById', () => ({
    select: async () => ({ _id: userId, name: 'Người kiểm thử', isBlocked: false }),
  }));
});
afterEach(() => mock.restoreAll());

const request = async (body, options = {}) => {
  const response = await fetch(`${baseUrl}${options.path ?? ''}`, {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(options.auth === false ? {} : { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

test('POST rejects invalid review content before querying places or writing reviews', async () => {
  const findPlace = mock.method(Hotel, 'findById', () => { throw new Error('must not query places'); });
  const findDuplicate = mock.method(Review, 'findOne', () => { throw new Error('must not query reviews'); });
  const save = mock.method(Review.prototype, 'save', async () => { throw new Error('must not save'); });
  for (const patch of [
    { rating: 3.5 }, { rating: '3.5' }, { rating: 6 }, { rating: -1 },
    { rating: true }, { rating: [5] }, { rating: {} },
    { comment: ' \t\n\u00a0 ' }, { comment: 'a'.repeat(2001) },
    { comment: 123 }, { comment: ['good'] }, { comment: {} },
  ]) {
    const { status, body } = await request({ ...validBody, ...patch });
    assert.equal(status, 400, JSON.stringify(patch).slice(0, 100));
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.equal(typeof body.message, 'string');
  }
  assert.equal(findPlace.mock.callCount(), 0);
  assert.equal(findDuplicate.mock.callCount(), 0);
  assert.equal(save.mock.callCount(), 0);
});

test('POST keeps the 201 response and saves normalized input using the existing review model', async () => {
  let savedReview;
  let updatedRating;
  mock.method(Hotel, 'findById', async () => ({ _id: placeId }));
  mock.method(Review, 'findOne', async () => null);
  mock.method(Review.prototype, 'save', async function () {
    await this.validate();
    savedReview = this;
    return this;
  });
  mock.method(Review, 'find', async () => [{ rating: 5 }]);
  mock.method(Hotel, 'findByIdAndUpdate', async (id, update) => { updatedRating = { id, update }; });

  const { status, body } = await request({ ...validBody, itemType: 'hotel', rating: '5', comment: '  Rất tốt!\nSẽ quay lại.  ' });
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(body).sort(), ['message', 'review']);
  assert.equal(body.message, 'Đã gửi đánh giá');
  assert.equal(body.review.itemType, 'Hotel');
  assert.equal(body.review.rating, 5);
  assert.equal(body.review.comment, 'Rất tốt!\nSẽ quay lại.');
  assert.equal(body.review.user, userId);
  assert.equal(body.review.itemId, placeId);
  assert.equal(savedReview.comment, body.review.comment);
  assert.deepEqual(updatedRating, { id: placeId, update: { rating: 5, numReviews: 1 } });
});

test('POST accepts the 2000-character boundary after trimming', async () => {
  mock.method(Hotel, 'findById', async () => ({ _id: placeId }));
  mock.method(Review, 'findOne', async () => null);
  mock.method(Review.prototype, 'save', async function () { await this.validate(); return this; });
  mock.method(Review, 'find', async () => [{ rating: 5 }]);
  mock.method(Hotel, 'findByIdAndUpdate', async () => {});
  const comment = 'a'.repeat(2000);
  const { status, body } = await request({ ...validBody, comment: ` \n${comment}\t ` });
  assert.equal(status, 201);
  assert.equal(body.review.comment, comment);
});

test('POST still requires authentication before evaluating review content', async () => {
  const find = mock.method(Review, 'findOne', async () => { throw new Error('must not query reviews'); });
  const { status, body } = await request({ ...validBody, rating: 3.5 }, { auth: false });
  assert.equal(status, 401);
  assert.equal(body.code, 'AUTH_REQUIRED');
  assert.equal(find.mock.callCount(), 0);
});

test('POST retains missing-field errors without writing a review', async () => {
  const save = mock.method(Review.prototype, 'save', async () => { throw new Error('must not save'); });
  for (const input of [
    {}, [], { ...validBody, itemType: '' }, { ...validBody, itemId: '' },
    { ...validBody, rating: null }, { ...validBody, rating: '' },
    { ...validBody, comment: null }, { ...validBody, comment: '' },
  ]) {
    const { status, body } = await request(input);
    assert.equal(status, 400);
    assert.equal(body.code, 'MISSING_FIELDS');
  }
  assert.equal(save.mock.callCount(), 0);
});

test('POST retains duplicate-review rejection for otherwise valid content', async () => {
  mock.method(Hotel, 'findById', async () => ({ _id: placeId }));
  mock.method(Review, 'findOne', async () => ({ _id: 'existing-review' }));
  const save = mock.method(Review.prototype, 'save', async () => { throw new Error('must not save'); });
  const { status, body } = await request(validBody);
  assert.equal(status, 400);
  assert.equal(body.code, 'REVIEW_EXISTS');
  assert.equal(save.mock.callCount(), 0);
});

test('POST keeps existing place-type and missing-place error codes', async () => {
  const invalidType = await request({ ...validBody, itemType: 'unknown' });
  assert.equal(invalidType.status, 400);
  assert.equal(invalidType.body.code, 'INVALID_PLACE_TYPE');
  mock.method(Hotel, 'findById', async () => null);
  const missingPlace = await request(validBody);
  assert.equal(missingPlace.status, 404);
  assert.equal(missingPlace.body.code, 'PLACE_NOT_FOUND');
});

test('POST continues accepting the JWT cookie used by existing clients', async () => {
  mock.method(Hotel, 'findById', async () => ({ _id: placeId }));
  mock.method(Review, 'findOne', async () => null);
  mock.method(Review.prototype, 'save', async function () { await this.validate(); return this; });
  mock.method(Review, 'find', async () => [{ rating: 5 }]);
  mock.method(Hotel, 'findByIdAndUpdate', async () => {});
  const { status, body } = await request(validBody, { auth: false, headers: { Cookie: `jwt=${token}` } });
  assert.equal(status, 201);
  assert.equal(body.review.rating, 5);
});

test('GET public reviews keeps its envelope and does not normalize existing database records', async () => {
  const legacyReviews = [{ _id: 'legacy-review', rating: 3.5, comment: '  Nội dung cũ  ' }];
  let filter;
  mock.method(Review, 'find', (query) => {
    filter = query;
    return { populate: () => ({ sort: async () => legacyReviews }) };
  });
  const { status, body } = await request(undefined, { method: 'GET', path: `/hotel/${placeId}`, auth: false });
  assert.equal(status, 200);
  assert.deepEqual(body, { total: 1, reviews: legacyReviews });
  assert.deepEqual(filter, { itemId: placeId, itemType: 'Hotel' });
});

test('GET my reviews retains its envelope and excludes places already deleted', async () => {
  const activeReview = { _id: 'my-review', rating: 5, comment: 'Rất tốt', itemId: { _id: placeId } };
  mock.method(Review, 'find', () => ({
    select: () => ({ populate: () => ({ sort: async () => [activeReview, { _id: 'orphan', itemId: null }] }) }),
  }));
  const { status, body } = await request(undefined, { method: 'GET', path: '/me' });
  assert.equal(status, 200);
  assert.deepEqual(body, { total: 1, reviews: [activeReview] });
});

test('DELETE still enforces review ownership and returns the existing success response', async () => {
  const reviewId = '507f1f77bcf86cd799439022';
  const find = mock.method(Review, 'findById', async () => ({ user: 'another-user' }));
  const remove = mock.method(Review, 'deleteOne', async () => ({ deletedCount: 1 }));
  const forbidden = await request(undefined, { method: 'DELETE', path: `/${reviewId}` });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.code, 'NOT_OWNER');
  assert.equal(remove.mock.callCount(), 0);

  find.mock.mockImplementation(async () => ({ user: userId, itemId: placeId, itemType: 'Hotel' }));
  mock.method(Review, 'find', async () => []);
  const update = mock.method(Hotel, 'findByIdAndUpdate', async () => {});
  const success = await request(undefined, { method: 'DELETE', path: `/${reviewId}` });
  assert.equal(success.status, 200);
  assert.deepEqual(success.body, { message: 'Đã xóa đánh giá' });
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(update.mock.calls[0].arguments, [placeId, { rating: 0, numReviews: 0 }]);
});
