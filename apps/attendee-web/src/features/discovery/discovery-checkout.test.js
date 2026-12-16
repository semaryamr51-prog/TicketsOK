import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEventsPath, extractEvent, extractEvents, formatPrice, normalizeEvent, normalizeTicketType } from './eventUtils.js';

const eventId = '68ae00000000000000000001';
const ticketTypeId = '68ad00000000000000000001';
const event = {
  id: eventId,
  organizerId: '68aa00000000000000000001',
  title: 'Cairo Jazz Night',
  category: 'Music',
  venue: 'Cairo Opera House',
  startsAt: '2030-12-20T18:00:00.000Z',
  status: 'published',
  ticketTypes: [
    { id: ticketTypeId, name: 'General', pricePiasters: 25000, capacity: 200, soldCount: 42, available: 158 },
    { id: '68ad00000000000000000002', name: 'VIP', pricePiasters: 60000, capacity: 50, soldCount: 50, available: 0 },
  ],
};

test('discovery combines encoded search, category and UTC date query values', () => {
  const url = new URL(buildEventsPath({ search: ' jazz & night ', category: 'Music', date: '2030-12-20' }), 'http://localhost');
  assert.equal(url.pathname, '/api/events');
  assert.equal(url.searchParams.get('search'), 'jazz & night');
  assert.equal(url.searchParams.get('category'), 'Music');
  assert.equal(url.searchParams.get('date'), '2030-12-20');
  assert.deepEqual([...url.searchParams.keys()].sort(), ['category', 'date', 'search']);
});

test('discovery omits empty filters and the all-categories value', () => {
  assert.equal(buildEventsPath(), '/api/events');
  assert.equal(buildEventsPath({ search: '   ', category: 'all', date: '' }), '/api/events');
  assert.equal(buildEventsPath({ category: 'all', date: '2030-12-20' }), '/api/events?date=2030-12-20');
});

test('ticket types retain piasters and derive remaining stock from backend fields', () => {
  const type = normalizeTicketType(event.ticketTypes[0]);
  assert.equal(type.id, ticketTypeId);
  assert.equal(type.pricePiasters, 25000);
  assert.equal(type.remaining, 158);
  assert.equal(type.purchasable, true);
  assert.equal(normalizeTicketType({ id: 'fallback', pricePiasters: 100, capacity: 10, soldCount: 3 }).remaining, 7);
  assert.equal(normalizeTicketType({ id: 'free', pricePiasters: 0, available: 2 }).purchasable, true);
});

test('sold-out, oversold and incomplete ticket types cannot be purchased', () => {
  assert.equal(normalizeTicketType(event.ticketTypes[1]).purchasable, false);
  const oversold = normalizeTicketType({ id: 'over', pricePiasters: 100, capacity: 3, soldCount: 5 });
  assert.equal(oversold.remaining, 0);
  assert.equal(oversold.purchasable, false);
  assert.equal(normalizeTicketType({ id: 'missing-stock', pricePiasters: 100 }).purchasable, false);
  assert.equal(normalizeTicketType({ id: 'missing-price', available: 5 }).purchasable, false);
  assert.equal(normalizeTicketType({ id: 'negative-price', pricePiasters: -1, available: 5 }).purchasable, false);
});

test('event normalization preserves references, status and ticket prices', () => {
  const normalized = normalizeEvent(event);
  assert.equal(normalized.id, eventId);
  assert.equal(normalized.organizerId, event.organizerId);
  assert.equal(normalized.status, 'published');
  assert.equal(normalized.tickets.length, 2);
  assert.equal(normalized.fromPricePiasters, 25000);
  assert.equal(normalized.tickets[0].remaining, 158);
  assert.equal(normalized.tickets[1].purchasable, false);
  assert.equal(normalizeEvent({ id: 'empty', ticketTypes: [] }).fromPricePiasters, null);
  const cheapestSoldOut = normalizeEvent({ ...event, ticketTypes: [
    { id: 'sold-out-cheap', pricePiasters: 1000, available: 0 },
    { id: 'available-price', pricePiasters: 5000, available: 2 },
  ] });
  assert.equal(cheapestSoldOut.fromPricePiasters, 5000);
});

test('discovery consumes backend items lists and flat event details', () => {
  const listed = extractEvents({ items: [event] });
  assert.equal(listed.length, 1);
  assert.equal(listed[0].tickets[0].pricePiasters, 25000);
  assert.equal(extractEvent(event).id, eventId);
  assert.equal(extractEvent(event).organizerId, event.organizerId);
  assert.deepEqual(extractEvents({ items: [] }), []);
});

test('prices are displayed in EGP from integer piasters without assuming missing values are free', () => {
  assert.equal(formatPrice(25000), '250.00 EGP');
  assert.equal(formatPrice(9950), '99.50 EGP');
  assert.equal(formatPrice(0), '0.00 EGP');
  for (const missing of [null, undefined, '']) assert.equal(formatPrice(missing), 'Price unavailable');
});
