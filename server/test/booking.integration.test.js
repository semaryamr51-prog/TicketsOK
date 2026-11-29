/**
 * M4 booking integration tests.
 *
 * These hit the real Express app against a real MongoDB replica set, because
 * the rules they check (atomic stock allocation, exactly-once restore,
 * one-time check-in) only exist at the database level. A mock cannot prove them.
 *
 * Just run them:
 *
 *   npm test -w server
 *
 * With no MONGODB_URI_TEST set, the suite starts a throwaway in-memory replica
 * set (mongodb-memory-server, a devDependency) and drops it afterwards, so it
 * works on any machine and in CI with no setup.
 *
 * To run against a real cluster instead, point MONGODB_URI_TEST at a
 * DISPOSABLE database: the suite drops whatever database it connects to.
 *
 *   MONGODB_URI_TEST="mongodb+srv://.../tickets_ok_test" npm test -w server
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';

const MONGO_URI = process.env.MONGODB_URI_TEST;

process.env.JWT_SECRET ||= 'integration-test-secret-value-32-chars-min';

let server;
let baseUrl;
let models;
let memoryServer;

// ---------------------------------------------------------------- harness ---

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

let userSeq = 0;

async function makeUser(role) {
  userSeq += 1;
  const user = await models.User.create({
    fullName: `${role} ${userSeq}`,
    email: `${role}${userSeq}.${Date.now()}@example.test`,
    passwordHash: 'not-used-in-these-tests',
    role,
  });
  const token = jwt.sign({ role }, process.env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: '1h',
    algorithm: 'HS256',
  });
  return { user, token };
}

async function makeEvent({
  capacity = 10,
  pricePiasters = 5000,
  startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000),
  status = 'published',
} = {}) {
  const organizer = await makeUser('organizer');
  const event = await models.Event.create({
    organizerId: organizer.user._id,
    title: 'Integration test event',
    description: 'Created by the booking integration suite',
    category: 'music',
    startsAt,
    venue: 'Test hall',
    imageUrl: 'https://example.test/event.jpg',
    status,
  });
  const ticketType = await models.TicketType.create({
    eventId: event._id,
    name: 'General admission',
    pricePiasters,
    capacity,
    soldCount: 0,
  });
  return { organizer, event, ticketType };
}

const bookingBody = (event, ticketType, quantity = 1) => ({
  eventId: String(event._id),
  ticketTypeId: String(ticketType._id),
  quantity,
  simulatedCheckoutAccepted: true,
});

const soldCountOf = async (ticketType) => {
  const fresh = await models.TicketType.findById(ticketType._id).lean();
  return fresh.soldCount;
};

// --------------------------------------------------------------- lifecycle ---

before(async () => {
  let uri = MONGO_URI;

  if (!uri) {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    uri = memoryServer.getUri();
  }

  await mongoose.connect(uri);
  models = await import('../src/models/index.js');
  const { app } = await import('../src/app.js');
  await mongoose.connection.dropDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

// ------------------------------------------------------------------- tests ---

test('checkout reserves stock and issues one ticket per unit', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 10 });
  const attendee = await makeUser('attendee');

  const res = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 3),
  });

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.quantity, 3);
  assert.equal(res.body.totalPiasters, 3 * ticketType.pricePiasters);
  assert.equal(res.body.tickets.length, 3);
  assert.equal(new Set(res.body.tickets.map((t) => t.ticketCode)).size, 3);
  assert.equal(await soldCountOf(ticketType), 3);
});

test('price comes from the database, not from the request body', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 5, pricePiasters: 7500 });
  const attendee = await makeUser('attendee');

  const res = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: { ...bookingBody(event, ticketType, 1), totalPiasters: 1, unitPricePiasters: 1 },
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.totalPiasters, 7500);
});

test('simultaneous requests can never oversell the last tickets', async () => {
  const capacity = 5;
  const { event, ticketType } = await makeEvent({ capacity });

  const attendees = await Promise.all(Array.from({ length: 25 }, () => makeUser('attendee')));

  const results = await Promise.all(
    attendees.map((a) =>
      api('/api/bookings', {
        method: 'POST',
        token: a.token,
        body: bookingBody(event, ticketType, 1),
      }),
    ),
  );

  const created = results.filter((r) => r.status === 201);
  const rejected = results.filter((r) => r.status === 409);

  assert.equal(created.length, capacity, 'exactly capacity bookings may succeed');
  assert.equal(rejected.length, 25 - capacity, 'the rest must fail with 409');
  assert.equal(await soldCountOf(ticketType), capacity, 'soldCount must equal capacity');

  const tickets = await models.Ticket.countDocuments({ ticketTypeId: ticketType._id });
  const bookings = await models.Booking.countDocuments({ ticketTypeId: ticketType._id });
  assert.equal(tickets, capacity, 'no orphan or extra tickets');
  assert.equal(bookings, capacity, 'no partial bookings');
});

test('a multi-ticket request cannot oversell either', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 10 });
  const attendees = await Promise.all(Array.from({ length: 20 }, () => makeUser('attendee')));

  const results = await Promise.all(
    attendees.map((a) =>
      api('/api/bookings', {
        method: 'POST',
        token: a.token,
        body: bookingBody(event, ticketType, 2),
      }),
    ),
  );

  assert.equal(results.filter((r) => r.status === 201).length, 5);
  assert.equal(await soldCountOf(ticketType), 10);

  const tickets = await models.Ticket.countDocuments({ ticketTypeId: ticketType._id });
  assert.equal(tickets, 10);
});

test('cancellation restores inventory exactly once', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 5 });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 3),
  });
  assert.equal(await soldCountOf(ticketType), 3);

  const first = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: attendee.token,
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.status, 'cancelled');
  assert.equal(await soldCountOf(ticketType), 0, 'stock is restored');

  const second = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: attendee.token,
  });
  assert.equal(second.status, 409, 'a repeated cancel must be refused');
  assert.equal(await soldCountOf(ticketType), 0, 'stock must not be restored twice');

  const voided = await models.Ticket.countDocuments({
    bookingId: booking.body.id,
    status: 'void',
  });
  assert.equal(voided, 3);
});

test('a booking with a used ticket cannot be cancelled', async () => {
  const { organizer, event, ticketType } = await makeEvent({ capacity: 5 });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 2),
  });

  const checkIn = await api('/api/tickets/check-in', {
    method: 'POST',
    token: organizer.token,
    body: { ticketCode: booking.body.tickets[0].ticketCode },
  });
  assert.equal(checkIn.status, 200);

  const cancel = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: attendee.token,
  });
  assert.equal(cancel.status, 409);
  assert.equal(await soldCountOf(ticketType), 2, 'inventory is untouched');

  const stillIssued = await models.Ticket.countDocuments({
    bookingId: booking.body.id,
    status: 'issued',
  });
  assert.equal(stillIssued, 1, 'the untouched ticket stays valid');
});

test('a ticket can only be checked in once', async () => {
  const { organizer, event, ticketType } = await makeEvent({ capacity: 3 });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });
  const code = booking.body.tickets[0].ticketCode;

  const first = await api('/api/tickets/check-in', {
    method: 'POST',
    token: organizer.token,
    body: { ticketCode: code },
  });
  assert.equal(first.status, 200);
  assert.equal(first.body.status, 'used');

  const second = await api('/api/tickets/check-in', {
    method: 'POST',
    token: organizer.token,
    body: { ticketCode: code },
  });
  assert.equal(second.status, 409, 'a second check-in must be refused');

  const used = await models.Ticket.countDocuments({ ticketCode: code, status: 'used' });
  assert.equal(used, 1);
});

test('simultaneous check-ins of one ticket mark it used exactly once', async () => {
  const { organizer, event, ticketType } = await makeEvent({ capacity: 3 });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });
  const code = booking.body.tickets[0].ticketCode;

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      api('/api/tickets/check-in', {
        method: 'POST',
        token: organizer.token,
        body: { ticketCode: code },
      }),
    ),
  );

  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 9);
});

test('only the event owner can check a ticket in', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 3 });
  const attendee = await makeUser('attendee');
  const stranger = await makeUser('organizer');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });

  const res = await api('/api/tickets/check-in', {
    method: 'POST',
    token: stranger.token,
    body: { ticketCode: booking.body.tickets[0].ticketCode },
  });
  assert.equal(res.status, 403);
});

test('an attendee cannot cancel someone else’s booking', async () => {
  const { event, ticketType } = await makeEvent({ capacity: 3 });
  const owner = await makeUser('attendee');
  const other = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: owner.token,
    body: bookingBody(event, ticketType, 1),
  });

  const res = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: other.token,
  });
  assert.equal(res.status, 404);
  assert.equal(await soldCountOf(ticketType), 1);
});

test('an organizer cannot read another organizer’s attendee list', async () => {
  const { event } = await makeEvent({ capacity: 3 });
  const stranger = await makeUser('organizer');

  const res = await api(`/api/organizer/events/${event._id}/bookings`, {
    token: stranger.token,
  });
  assert.equal(res.status, 403);
});

test('a cancelled event refuses bookings and check-ins', async () => {
  const { organizer, event, ticketType } = await makeEvent({ capacity: 3 });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });
  assert.equal(booking.status, 201);

  await models.Event.updateOne(
    { _id: event._id },
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
  );

  const secondBooking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });
  assert.equal(secondBooking.status, 409);
  assert.equal(await soldCountOf(ticketType), 1, 'no stock claimed for the refused booking');

  const checkIn = await api('/api/tickets/check-in', {
    method: 'POST',
    token: organizer.token,
    body: { ticketCode: booking.body.tickets[0].ticketCode },
  });
  assert.equal(checkIn.status, 409);

  const cleanup = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: attendee.token,
  });
  assert.equal(cleanup.status, 200, 'record cleanup stays possible for a cancelled event');
});

test('a booking cannot be cancelled after the event has started', async () => {
  const { event, ticketType } = await makeEvent({
    capacity: 3,
    startsAt: new Date(Date.now() - 60 * 60 * 1000),
  });
  const attendee = await makeUser('attendee');

  const booking = await api('/api/bookings', {
    method: 'POST',
    token: attendee.token,
    body: bookingBody(event, ticketType, 1),
  });
  assert.equal(booking.status, 201);

  const cancel = await api(`/api/bookings/${booking.body.id}/cancel`, {
    method: 'PATCH',
    token: attendee.token,
  });
  assert.equal(cancel.status, 409);
  assert.equal(await soldCountOf(ticketType), 1);
});
