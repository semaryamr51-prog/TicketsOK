import test from 'node:test';
import assert from 'node:assert/strict';
import { isObjectId, validateEventInput, validateTicketTypeInput } from '../src/modules/events/validation.js';

const now = new Date('2026-11-27T00:00:00Z');
const validEvent = {
  title: 'Cairo Tech Meetup', description: 'Talks', category: 'Technology',
  startsAt: '2027-02-01T18:00:00Z', venue: 'Cairo Hall', imageUrl: 'https://example.com/e.jpg',
};

test('accepts a valid event with all six fields', () => {
  const { issues, value } = validateEventInput(validEvent, { now });
  assert.deepEqual(issues, []);
  assert.ok(value.startsAt instanceof Date);
});
test('reports every missing field', () => {
  const { issues } = validateEventInput({}, { now });
  assert.equal(issues.length, 6);
});
test('rejects past dates and bad date formats', () => {
  assert.ok(validateEventInput({ ...validEvent, startsAt: '2020-01-01T10:00:00Z' }, { now }).issues.length);
  assert.ok(validateEventInput({ ...validEvent, startsAt: 'tomorrow' }, { now }).issues.length);
});
test('imageUrl must be http or https', () => {
  assert.ok(validateEventInput({ ...validEvent, imageUrl: 'javascript:alert(1)' }, { now }).issues.length);
  assert.ok(validateEventInput({ ...validEvent, imageUrl: 'not a url' }, { now }).issues.length);
});
test('rejects non-string values and unknown fields', () => {
  assert.ok(validateEventInput({ ...validEvent, title: { $gt: '' } }, { now }).issues.length);
  const r = validateEventInput({ ...validEvent, status: 'cancelled', organizerId: 'x' }, { now });
  assert.ok(r.issues.some((i) => i.startsWith('unknown fields')));
  assert.equal('status' in r.value, false);
});
test('enforces the maximum title length', () => {
  assert.ok(validateEventInput({ ...validEvent, title: 'a'.repeat(141) }, { now }).issues.length);
});
test('partial update requires at least one field', () => {
  assert.ok(validateEventInput({}, { partial: true, now }).issues.length);
  assert.deepEqual(validateEventInput({ venue: 'New Hall' }, { partial: true, now }).issues, []);
});

test('accepts a valid ticket type', () => {
  assert.deepEqual(validateTicketTypeInput({ name: 'General', pricePiasters: 25000, capacity: 80 }).issues, []);
  assert.deepEqual(validateTicketTypeInput({ name: 'Free', pricePiasters: 0, capacity: 1 }).issues, []);
});
test('rejects negative or fractional prices and zero or fractional capacity', () => {
  assert.ok(validateTicketTypeInput({ name: 'x', pricePiasters: -1, capacity: 5 }).issues.length);
  assert.ok(validateTicketTypeInput({ name: 'x', pricePiasters: 10.5, capacity: 5 }).issues.length);
  assert.ok(validateTicketTypeInput({ name: 'x', pricePiasters: 10, capacity: 0 }).issues.length);
  assert.ok(validateTicketTypeInput({ name: 'x', pricePiasters: 10, capacity: 2.5 }).issues.length);
  assert.ok(validateTicketTypeInput({ name: 'x', pricePiasters: '10', capacity: 5 }).issues.length);
});
test('partial update with capacity only', () => {
  const { issues, value } = validateTicketTypeInput({ capacity: 120 }, { partial: true });
  assert.deepEqual(issues, []);
  assert.deepEqual(value, { capacity: 120 });
});
test('isObjectId', () => {
  assert.ok(isObjectId('68ae00000000000000000011'));
  assert.equal(isObjectId('123'), false);
  assert.equal(isObjectId({ $ne: null }), false);
});
