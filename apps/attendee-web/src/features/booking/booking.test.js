import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMyBookingsWithEvents } from './api.js';
import { formatDateTime, formatMoney, isCancellable, shortId, ticketStatusLabel } from './format.js';

const now = new Date('2030-01-01T12:00:00.000Z');
const booking = {
  id: 'booking-1', status: 'confirmed', quantity: 2,
  event: { status: 'published', startsAt: '2030-01-02T12:00:00.000Z' },
  tickets: [{ id: 't1', status: 'issued' }, { id: 't2', status: 'issued' }],
};

test('booking amounts use EGP piasters and missing dates remain unavailable', () => {
  assert.equal(formatMoney(25000), '250.00 EGP');
  assert.equal(formatMoney(0), '0.00 EGP');
  assert.equal(formatMoney(undefined), '—');
  assert.equal(formatDateTime(undefined), '—');
  assert.equal(formatDateTime('invalid-date'), '—');
});

test('booking dates survive event loading and use local date and time formatting', async () => {
  const createdAt = '2029-12-20T14:05:00.000Z';
  const cancelledAt = '2029-12-21T17:30:00.000Z';
  const event = { id: 'e1', startsAt: '2030-01-02T12:00:00.000Z' };
  const items = [
    { id: 'b1', eventId: event.id, status: 'cancelled', createdAt, cancelledAt },
    { id: 'b2', eventId: event.id, status: 'confirmed', createdAt: null, cancelledAt: null },
  ];
  const [cancelled, legacy] = await fetchMyBookingsWithEvents(async (path) =>
    path === '/api/bookings/my' ? { items } : event
  );
  const local = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  assert.equal(formatDateTime(cancelled.createdAt), local.format(new Date(createdAt)));
  assert.equal(formatDateTime(cancelled.cancelledAt), local.format(new Date(cancelledAt)));
  assert.equal(formatDateTime(legacy.createdAt), '—');
});

test('ticket status labels distinguish issued, used and cancelled tickets', () => {
  assert.equal(ticketStatusLabel('issued'), 'Not used yet');
  assert.equal(ticketStatusLabel('used'), 'Checked in');
  assert.equal(ticketStatusLabel('void'), 'Invalid (cancelled)');
  assert.equal(ticketStatusLabel('other'), 'Unavailable data');
  assert.equal(shortId('1234567890abcdef'), '90abcdef');
  assert.equal(shortId(null), '—');
});

test('a future confirmed booking with every ticket issued can be cancelled', () => {
  assert.equal(isCancellable(booking, now), true);
  assert.equal(isCancellable({ ...booking, status: 'cancelled' }, now), false);
  assert.equal(isCancellable(null, now), false);
});

test('used, void and incomplete ticket sets cannot be cancelled', () => {
  assert.equal(isCancellable({ ...booking, tickets: [{ status: 'issued' }] }, now), false);
  for (const status of ['used', 'void']) {
    assert.equal(isCancellable({ ...booking, tickets: [{ status }, { status: 'issued' }] }, now), false);
  }
});

test('published bookings cannot be cancelled at or after the event starts', () => {
  assert.equal(isCancellable({ ...booking, event: { status: 'published', startsAt: now.toISOString() } }, now), false);
  assert.equal(isCancellable({ ...booking, event: { status: 'published', startsAt: '2029-12-31T12:00:00.000Z' } }, now), false);
});

test('an organizer-cancelled event allows cancellation even after its former start', () => {
  assert.equal(isCancellable({ ...booking, event: { status: 'cancelled', startsAt: '2029-12-31T12:00:00.000Z' } }, now), true);
});

test('unknown event data does not assume a booking can be cancelled', () => {
  assert.equal(isCancellable({ ...booking, event: null }, now), false);
  assert.equal(isCancellable({ ...booking, event: { status: 'published', startsAt: 'invalid-date' } }, now), false);
  assert.equal(isCancellable({ ...booking, event: { status: 'unknown', startsAt: '2030-01-02T12:00:00.000Z' } }, now), false);
});
