import test from 'node:test';
import assert from 'node:assert/strict';
import { egpToPiasters, formatPrice, fromLocalInput, piastersToEgp, statusOf, toLocalInput, TICKET_STATUS } from '../src/lib/format.js';
import { validateEventForm, validateTicketTypeForm } from '../src/lib/validation.js';
import { checkInErrorMessage, checkInTone } from '../src/lib/errors.js';
import { matchRoute } from '../src/lib/useHashRoute.js';

const now = new Date('2026-12-01T00:00:00Z');
const validEvent = { title: 'Meetup', description: 'Talks', category: 'Music', startsLocal: '2027-03-01T18:00', venue: 'Cairo Hall', imageUrl: 'https://example.com/a.jpg' };

test('price conversion between EGP text and piasters', () => {
  assert.equal(egpToPiasters('250'), 25000);
  assert.equal(egpToPiasters('99.50'), 9950);
  assert.equal(egpToPiasters('0'), 0);
  assert.equal(egpToPiasters('99.55'), 9955);
  for (const bad of ['', 'abc', '-5', '1.234', '1,5', '1e3']) assert.equal(egpToPiasters(bad), null, bad);
  assert.equal(piastersToEgp(25000), '250.00');
  assert.equal(formatPrice(0), 'Free');
  assert.match(formatPrice(25000), /250/);
});

test('local datetime round trip produces an ISO string with Z', () => {
  const iso = fromLocalInput('2027-03-01T18:00');
  assert.match(iso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(toLocalInput(iso), '2027-03-01T18:00');
  assert.equal(fromLocalInput(''), null);
  assert.equal(fromLocalInput('not a date'), null);
});

test('event form accepts valid input', () => {
  assert.deepEqual(validateEventForm(validEvent, { now }), {});
});

test('event form reports every missing field', () => {
  const errors = validateEventForm({ title: '', description: '', category: '', startsLocal: '', venue: '', imageUrl: '' }, { now });
  assert.deepEqual(Object.keys(errors).sort(), ['category', 'description', 'imageUrl', 'startsLocal', 'title', 'venue']);
});

test('event form rejects past dates, long text and unsafe image URLs', () => {
  assert.ok(validateEventForm({ ...validEvent, startsLocal: '2020-01-01T10:00' }, { now }).startsLocal);
  assert.ok(validateEventForm({ ...validEvent, title: 'a'.repeat(141) }, { now }).title);
  assert.ok(validateEventForm({ ...validEvent, imageUrl: 'javascript:alert(1)' }, { now }).imageUrl);
  assert.ok(validateEventForm({ ...validEvent, imageUrl: 'ftp://example.com/a.png' }, { now }).imageUrl);
});

test('editing an event does not re-check a start date that was not changed', () => {
  const errors = validateEventForm({ ...validEvent, startsLocal: '2020-01-01T10:00' }, { now, checkStart: false });
  assert.deepEqual(errors, {});
});

test('ticket type form converts values and validates ranges', () => {
  const ok = validateTicketTypeForm({ name: ' VIP ', price: '99.50', capacity: '40' });
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.value, { name: 'VIP', pricePiasters: 9950, capacity: 40 });
  assert.deepEqual(validateTicketTypeForm({ name: 'Free', price: '0', capacity: '0' }).errors, {});
  assert.ok(validateTicketTypeForm({ name: '', price: '1', capacity: '1' }).errors.name);
  assert.ok(validateTicketTypeForm({ name: 'x', price: '-1', capacity: '1' }).errors.price);
  assert.ok(validateTicketTypeForm({ name: 'x', price: '1', capacity: '2.5' }).errors.capacity);
  assert.ok(validateTicketTypeForm({ name: 'x', price: '1', capacity: '100001' }).errors.capacity);
});

test('capacity cannot go below the tickets already allocated', () => {
  assert.ok(validateTicketTypeForm({ name: 'x', price: '1', capacity: '2' }, { soldCount: 3 }).errors.capacity);
  assert.deepEqual(validateTicketTypeForm({ name: 'x', price: '1', capacity: '3' }, { soldCount: 3 }).errors, {});
});

test('check-in error messages are specific and used tickets are a warning', () => {
  assert.match(checkInErrorMessage({ code: 'TICKET_ALREADY_USED' }), /Already used/);
  assert.match(checkInErrorMessage({ code: 'FORBIDDEN' }), /do not manage/);
  assert.match(checkInErrorMessage({ code: 'INVALID_QR' }), /Invalid/);
  assert.match(checkInErrorMessage({ code: 'EVENT_NOT_AVAILABLE' }), /cancelled/);
  assert.equal(checkInErrorMessage({ code: 'X', message: 'Custom' }), 'Custom');
  assert.equal(checkInTone({ code: 'TICKET_ALREADY_USED' }), 'warning');
  assert.equal(checkInTone({ code: 'FORBIDDEN' }), 'error');
});

test('unknown statuses do not crash the badge lookup', () => {
  assert.equal(statusOf(TICKET_STATUS, 'used').label, 'Used');
  assert.equal(statusOf(TICKET_STATUS, 'weird').label, 'weird');
});

test('hash routes', () => {
  assert.deepEqual(matchRoute('/events'), { name: 'list' });
  assert.deepEqual(matchRoute(''), { name: 'list' });
  assert.deepEqual(matchRoute('/events/new'), { name: 'create' });
  assert.deepEqual(matchRoute('/events/abc'), { name: 'manage', eventId: 'abc' });
  assert.deepEqual(matchRoute('/events/abc/edit'), { name: 'edit', eventId: 'abc' });
  assert.deepEqual(matchRoute('/events/abc/bookings'), { name: 'bookings', eventId: 'abc' });
  assert.deepEqual(matchRoute('/scan'), { name: 'scan' });
  assert.deepEqual(matchRoute('/nope/1/2/3'), { name: 'notFound' });
});
