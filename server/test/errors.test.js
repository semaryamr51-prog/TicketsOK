import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError, errorHandler } from '../src/shared/errors.js';

function respond(error) {
  const response = { status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  errorHandler(error, {}, response, () => {});
  return response;
}

test('unexpected database errors retain the public string code and hide internal details', (t) => {
  t.mock.method(console, 'error', () => {});
  const error = Object.assign(new Error('Private database details'), { code: 112, details: { internal: 'Private data' } });
  const response = respond(error);
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
});

test('controlled errors retain their documented code and validation details', () => {
  const response = respond(new AppError(400, 'VALIDATION_ERROR', 'Invalid request', ['quantity must be positive']));
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: { code: 'VALIDATION_ERROR', message: 'Invalid request', details: ['quantity must be positive'] } });
});
