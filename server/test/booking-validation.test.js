import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateBookingInput,
  validateCheckInInput
} from '../src/modules/booking/validation.js';

const validBooking = {
  eventId: '507f1f77bcf86cd799439011',
  ticketTypeId: '507f1f77bcf86cd799439012',
  quantity: 2,
  simulatedCheckoutAccepted: true,
};

test('accepts valid booking input', () => {
  assert.deepEqual(validateBookingInput(validBooking), []);
});

test('rejects invalid MongoDB ObjectIds', () => {
  const input = { ...validBooking, eventId: '123' };
  assert.ok(validateBookingInput(input).length > 0);
});

test('rejects quantity below 1', () => {
  const input = { ...validBooking, quantity: 0 };
  assert.ok(validateBookingInput(input).length > 0);
});

test('rejects quantity above 20', () => {
  const input = { ...validBooking, quantity: 21 };
  assert.ok(validateBookingInput(input).length > 0);
});

test('rejects decimal quantity', () => {
  const input = { ...validBooking, quantity: 2.5 };
  assert.ok(validateBookingInput(input).length > 0);
});

test('rejects checkout not accepted', () => {
  const input = { ...validBooking, simulatedCheckoutAccepted: false };
  assert.ok(validateBookingInput(input).length > 0);
});

test('rejects missing request body', () => {
  assert.ok(validateBookingInput(undefined).length > 0);
});

test('accepts valid check-in input', () => {
  assert.deepEqual(
    validateCheckInInput({ ticketCode: 'TK_valid123' }),
    []
  );
});

test('rejects missing ticketCode', () => {
  assert.ok(
    validateCheckInInput({}).length > 0
  );
});

test('rejects empty ticketCode', () => {
  assert.ok(
    validateCheckInInput({ ticketCode: '   ' }).length > 0
  );
});

test('rejects non-string ticketCode', () => {
  assert.ok(
    validateCheckInInput({ ticketCode: 12345 }).length > 0
  );
});

test('rejects missing request body for check-in', () => {
  assert.ok(
    validateCheckInInput(undefined).length > 0
  );
});
