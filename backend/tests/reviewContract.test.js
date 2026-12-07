import assert from 'node:assert/strict';
import { test } from 'node:test';
import swaggerSpec from '../docs/swagger.js';
import { MAX_REVIEW_COMMENT_LENGTH } from '../utils/reviewValidation.js';

test('Swagger documents integer stars and the comment limit after normalization', () => {
  const operation = swaggerSpec.paths['/reviews'].post;
  const schema = operation.requestBody.content['application/json'].schema;
  assert.deepEqual(schema.required, ['itemType', 'itemId', 'rating', 'comment']);
  assert.equal(schema.properties.rating.type, 'integer');
  assert.equal(schema.properties.rating.minimum, 1);
  assert.equal(schema.properties.rating.maximum, 5);
  assert.equal(schema.properties.comment.type, 'string');
  assert.equal(schema.properties.comment.pattern, '\\S');
  assert.ok(schema.properties.comment.description.includes(String(MAX_REVIEW_COMMENT_LENGTH)));
  assert.ok(schema.properties.comment.description.includes('trim'));
  // A raw maxLength would incorrectly reject accepted padding around a 2000-character comment.
  assert.equal(schema.properties.comment.maxLength, undefined);
});

test('Swagger retains the existing response statuses and error envelope for review creation', () => {
  const responses = swaggerSpec.paths['/reviews'].post.responses;
  assert.deepEqual(Object.keys(responses).sort(), ['201', '400', '401']);
  assert.equal(responses['400'].content['application/json'].schema.$ref, '#/components/schemas/ErrorResponse');
  assert.ok(responses['400'].description.includes('VALIDATION_ERROR'));
});
