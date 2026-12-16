import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
process.env.JWT_SECRET ||= 'integration-test-secret-value-32-chars-min';

let server;
let baseUrl;
let models;
let memoryServer;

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

before(async () => {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  memoryServer = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  models = await import('../src/models/index.js');
  const { connectDatabase } = await import('../src/config/db.js');
  await connectDatabase(memoryServer.getUri());
  const { app } = await import('../src/app.js');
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

test('authenticated booking responses preserve stored timestamps through cancellation', async () => {
  const { event, organizer, ticketType } = await makeEvent();
  const { token } = await makeUser('attendee');
  const created = await api('/api/bookings', { method: 'POST', token, body: bookingBody(event, ticketType) });
  assert.equal(created.status, 201);
  const { id } = created.body;
  const original = await models.Booking.findById(id).lean();

  async function checkResponses(response, stored) {
    const mine = await api('/api/bookings/my', { token });
    const managed = await api(`/api/organizer/events/${event.id}/bookings`, { token: organizer.token });
    assert.equal(mine.status, 200);
    assert.equal(managed.status, 200);
    for (const booking of [response, mine.body.items[0], managed.body.items[0]]) {
      assert.equal(booking.id, id);
      assert.equal(booking.createdAt, original.createdAt.toISOString());
      assert.equal(booking.updatedAt, stored.updatedAt.toISOString());
      assert.equal(booking.cancelledAt, stored.cancelledAt?.toISOString() ?? null);
    }
  }

  await checkResponses(created.body, original);
  const stranger = await makeUser('attendee');
  const other = await api('/api/bookings/my', { token: stranger.token });
  assert.deepEqual(other.body.items, []);

  const cancelled = await api(`/api/bookings/${id}/cancel`, { method: 'PATCH', token });
  assert.equal(cancelled.status, 200);
  const stored = await models.Booking.findById(id).lean();
  assert.ok(stored.cancelledAt instanceof Date);
  await checkResponses(cancelled.body, stored);
});

test('legacy bookings without timestamps return null dates', async () => {
  const { event, ticketType } = await makeEvent();
  const { token } = await makeUser('attendee');
  const created = await api('/api/bookings', { method: 'POST', token, body: bookingBody(event, ticketType) });
  assert.equal(created.status, 201);
  await models.Booking.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(created.body.id) },
    { $unset: { createdAt: '', updatedAt: '', cancelledAt: '' } }
  );
  const mine = await api('/api/bookings/my', { token });
  assert.equal(mine.status, 200);
  const [booking] = mine.body.items;
  assert.equal(booking.createdAt, null);
  assert.equal(booking.updatedAt, null);
  assert.equal(booking.cancelledAt, null);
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

test('registration, login and current user preserve roles and hide password hashes', async () => {
  for (const role of ['attendee', 'organizer']) {
    const email = `auth-${role}@example.test`;
    const registered = await api('/api/auth/register', {
      method: 'POST', body: { fullName: 'Auth Tester', email, password: 'Test-password-123', role },
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.user.role, role);
    assert.equal(registered.body.user.passwordHash, undefined);
    const stored = await models.User.findById(registered.body.user.id).select('+passwordHash');
    assert.notEqual(stored.passwordHash, 'Test-password-123');
    const login = await api('/api/auth/login', { method: 'POST', body: { email: email.toUpperCase(), password: 'Test-password-123' } });
    assert.equal(login.status, 200);
    const me = await api('/api/auth/me', { token: login.body.accessToken });
    assert.equal(me.body.user.id, registered.body.user.id);
    assert.equal(me.body.user.passwordHash, undefined);
    assert.equal((await api('/api/auth/register', { method: 'POST', body: { fullName: 'Duplicate', email, password: 'Test-password-123', role } })).status, 409);
    assert.equal((await api('/api/auth/login', { method: 'POST', body: { email, password: 'wrong' } })).status, 401);
  }
  assert.equal((await api('/api/auth/register', { method: 'POST', body: { role: 'admin' } })).status, 400);
  const invalidSubject = jwt.sign({ role: 'attendee' }, process.env.JWT_SECRET, { subject: 'invalid' });
  assert.equal((await api('/api/auth/me', { token: invalidSubject })).status, 401);
  assert.equal((await api('/api/auth/me', { token: 'invalid' })).status, 401);
  assert.equal((await api('/api/auth/me')).status, 401);
});

test('HTTP workflow creates, edits, discovers, books, resolves QR, checks in and cancels an event', async () => {
  const owner = await makeUser('organizer');
  const other = await makeUser('organizer');
  const attendee = await makeUser('attendee');
  const input = {
    title: 'Full workflow', description: 'Backend workflow', category: 'workflow',
    startsAt: new Date(Date.now() + 86_400_000).toISOString(), venue: 'Hall', imageUrl: 'https://example.test/image.png',
  };
  assert.equal((await api('/api/events', { method: 'POST', token: attendee.token, body: input })).status, 403);
  const created = await api('/api/events', { method: 'POST', token: owner.token, body: input });
  assert.equal(created.status, 201);
  const eventPath = `/api/events/${created.body.id}`;
  assert.equal((await api(eventPath, { method: 'PATCH', token: other.token, body: { title: 'Intrusion' } })).status, 403);
  assert.equal((await api(eventPath, { method: 'PATCH', token: owner.token, body: { title: 'Updated workflow' } })).status, 200);
  const type = await api(`${eventPath}/ticket-types`, { method: 'POST', token: owner.token, body: { name: 'Standard', capacity: 3, pricePiasters: 100 } });
  assert.equal(type.status, 201);
  const typePath = `${eventPath}/ticket-types/${type.body.id}`;
  assert.equal((await api(typePath, { method: 'PATCH', token: other.token, body: { capacity: 5 } })).status, 403);
  const discovery = await api('/api/events?search=Updated%20workflow&category=workflow');
  assert.equal(discovery.body.items.length, 1);
  assert.equal(discovery.body.items[0].ticketTypes[0].available, 3);
  const booked = await api('/api/bookings', { method: 'POST', token: attendee.token, body: { eventId: created.body.id, ticketTypeId: type.body.id, quantity: 2, simulatedCheckoutAccepted: true } });
  assert.equal(booked.status, 201);
  assert.equal((await api(typePath, { method: 'PATCH', token: owner.token, body: { capacity: 1 } })).status, 409);
  assert.equal((await api(typePath, { method: 'PATCH', token: owner.token, body: { capacity: 2, pricePiasters: 200 } })).status, 200);
  const listing = await api(`/api/organizer/events/${created.body.id}/bookings`, { token: owner.token });
  assert.equal(listing.body.items[0].attendee.id, String(attendee.user._id));
  assert.equal(listing.body.items[0].tickets.length, 2);
  assert.equal(listing.body.items[0].attendee.passwordHash, undefined);
  assert.ok((await api('/api/organizer/events', { token: owner.token })).body.items.some((event) => event.id === created.body.id));
  const code = booked.body.tickets[0].ticketCode;
  const qr = await api(`/api/qr/tickets/${code}`, { token: attendee.token });
  assert.equal(qr.status, 200);
  const stranger = await makeUser('attendee');
  assert.equal((await api(`/api/qr/tickets/${code}`, { token: stranger.token })).status, 404);
  assert.equal((await api('/api/qr/resolve', { method: 'POST', token: other.token, body: { payload: qr.body.payload } })).status, 403);
  assert.equal((await api('/api/qr/resolve', { method: 'POST', token: owner.token, body: { payload: `${qr.body.payload}x` } })).status, 400);
  const resolved = await api('/api/qr/resolve', { method: 'POST', token: owner.token, body: { payload: qr.body.payload } });
  assert.equal(resolved.status, 200);
  assert.equal((await models.Ticket.findOne({ ticketCode: code })).status, 'issued');
  assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: owner.token, body: { ticketCode: resolved.body.ticketCode } })).status, 200);
  assert.equal((await api(`${eventPath}/cancel`, { method: 'PATCH', token: other.token })).status, 403);
  assert.equal((await api(`${eventPath}/cancel`, { method: 'PATCH', token: owner.token })).status, 200);
  assert.equal((await api(`${eventPath}/cancel`, { method: 'PATCH', token: owner.token })).status, 409);
  assert.equal((await api(eventPath, { method: 'PATCH', token: owner.token, body: { title: 'Again' } })).status, 409);
  assert.equal((await api(`${eventPath}/ticket-types`, { method: 'POST', token: owner.token, body: { name: 'Late', capacity: 1, pricePiasters: 0 } })).status, 409);
  assert.equal((await api(typePath, { method: 'PATCH', token: owner.token, body: { capacity: 4 } })).status, 409);
  assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: owner.token, body: { ticketCode: booked.body.tickets[1].ticketCode } })).status, 409);
  assert.equal((await api(`/api/qr/tickets/${booked.body.tickets[1].ticketCode}`, { token: attendee.token })).status, 409);
  assert.ok((await api('/api/bookings/my', { token: attendee.token })).body.items.some((booking) => booking.id === booked.body.id));
  assert.equal((await api(eventPath)).body.status, 'cancelled');
  assert.equal((await api('/api/events?category=workflow')).body.items.length, 0);
});

test('failed ticket issuance rolls back booking and inventory', async (t) => {
  const { event, ticketType } = await makeEvent();
  const attendee = await makeUser('attendee');
  const insert = t.mock.method(models.Ticket, 'insertMany', async () => { throw new Error('Ticket issuance failure'); });
  const result = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType, 2) });
  insert.mock.restore();
  assert.equal(result.status, 500);
  assert.equal(await soldCountOf(ticketType), 0);
  assert.equal(await models.Booking.countDocuments({ eventId: event._id }), 0);
  assert.equal(await models.Ticket.countDocuments({ eventId: event._id }), 0);
});

test('simultaneous booking cancellations restore inventory once', async () => {
  const { event, ticketType } = await makeEvent();
  const attendee = await makeUser('attendee');
  const booking = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType, 2) });
  const results = await Promise.all(Array.from({ length: 8 }, () => api(`/api/bookings/${booking.body.id}/cancel`, { method: 'PATCH', token: attendee.token })));
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(results.filter((result) => result.status === 409).length, 7);
  assert.equal(await soldCountOf(ticketType), 0);
});

test('check-in racing cancellation has one valid outcome and consistent inventory', async () => {
  for (let i = 0; i < 5; i += 1) {
    const { organizer, event, ticketType } = await makeEvent();
    const attendee = await makeUser('attendee');
    const booking = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
    const [cancel, checkIn] = await Promise.all([
      api(`/api/bookings/${booking.body.id}/cancel`, { method: 'PATCH', token: attendee.token }),
      api('/api/tickets/check-in', { method: 'POST', token: organizer.token, body: { ticketCode: booking.body.tickets[0].ticketCode } }),
    ]);
    assert.ok((cancel.status === 200 && checkIn.status === 409) || (cancel.status === 409 && checkIn.status === 200));
    assert.equal(await soldCountOf(ticketType), cancel.status === 200 ? 0 : 1);
    const ticket = await models.Ticket.findById(booking.body.tickets[0].id);
    assert.equal(ticket.status, cancel.status === 200 ? 'void' : 'used');
  }
});

test('capacity reduction racing checkout never lowers capacity below allocation', async () => {
  for (let i = 0; i < 5; i += 1) {
    const { organizer, event, ticketType } = await makeEvent({ capacity: 1 });
    const attendee = await makeUser('attendee');
    const [edit, booking] = await Promise.all([
      api(`/api/events/${event._id}/ticket-types/${ticketType._id}`, { method: 'PATCH', token: organizer.token, body: { capacity: 0 } }),
      api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) }),
    ]);
    assert.ok((edit.status === 200 && booking.status === 409) || (edit.status === 409 && booking.status === 201));
    const fresh = await models.TicketType.findById(ticketType._id);
    assert.ok(fresh.capacity >= fresh.soldCount);
  }
});

test('event cancellation racing checkout leaves no usable tickets or partial bookings', async () => {
  for (let i = 0; i < 5; i += 1) {
    const { organizer, event, ticketType } = await makeEvent();
    const attendee = await makeUser('attendee');
    const [cancel, booking] = await Promise.all([
      api(`/api/events/${event._id}/cancel`, { method: 'PATCH', token: organizer.token }),
      api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) }),
    ]);
    assert.equal(cancel.status, 200);
    assert.ok([201, 409].includes(booking.status));
    const expected = booking.status === 201 ? 1 : 0;
    assert.equal(await soldCountOf(ticketType), expected);
    assert.equal(await models.Booking.countDocuments({ eventId: event._id }), expected);
    assert.equal(await models.Ticket.countDocuments({ eventId: event._id }), expected);
    if (expected) assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: organizer.token, body: { ticketCode: booking.body.tickets[0].ticketCode } })).status, 409);
  }
});

test('ratings and comments validate input, enforce roles and retain event-specific references', async () => {
  const { organizer, event } = await makeEvent();
  const attendee = await makeUser('attendee');
  const path = `/api/events/${event._id}`;
  assert.equal((await api(`${path}/ratings`, { method: 'POST', body: { score: 4 } })).status, 401);
  assert.equal((await api(`${path}/ratings`, { method: 'POST', token: organizer.token, body: { score: 4 } })).status, 403);
  for (const score of [0, 6, 1.5, '5', null]) assert.equal((await api(`${path}/ratings`, { method: 'POST', token: attendee.token, body: { score } })).status, 400);
  const ratings = await Promise.all(Array.from({ length: 3 }, () => api(`${path}/ratings`, { method: 'POST', token: attendee.token, body: { score: 4 } })));
  assert.equal(ratings.filter((result) => result.status === 201).length, 1);
  assert.equal(ratings.filter((result) => result.status === 409).length, 2);
  assert.equal((await api(`${path}/ratings`)).body.items[0].attendeeId, String(attendee.user._id));
  for (const text of ['', ' ', 'x'.repeat(2001), {}, null]) assert.equal((await api(`${path}/comments`, { method: 'POST', token: attendee.token, body: { text } })).status, 400);
  const comment = await api(`${path}/comments`, { method: 'POST', token: attendee.token, body: { text: ' Good event ' } });
  assert.equal(comment.status, 201);
  assert.equal(comment.body.text, 'Good event');
  assert.equal(comment.body.eventId, String(event._id));
  assert.equal((await api(`${path}/comments`)).body.items.length, 1);
  const { event: other } = await makeEvent();
  assert.equal((await api(`/api/events/${other._id}/comments`)).body.items.length, 0);
  assert.equal((await api('/api/events/invalid/comments')).status, 400);
  assert.equal((await api(`/api/events/${new mongoose.Types.ObjectId()}/ratings`)).status, 404);
});

test('attendee flags validate direction, explanation and event/booking ownership', async () => {
  const { event, ticketType } = await makeEvent();
  const attendee = await makeUser('attendee');
  const other = await makeUser('attendee');
  const booked = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
  const body = { eventId: String(event._id), reportedUserId: String(event.organizerId), bookingId: booked.body.id, direction: 'attendee_to_organizer', reason: 'misrepresented_event', details: 'Venue differed from description' };
  assert.equal((await api('/api/flags', { method: 'POST', token: attendee.token, body })).status, 201);
  assert.equal((await api('/api/flags', { method: 'POST', token: other.token, body })).status, 400);
  for (const changes of [{ reason: 'no_show' }, { details: '' }, { details: undefined }, { details: '  ' }, { details: null }, { reportedUserId: String(other.user._id) }, { direction: 'organizer_to_attendee' }, { eventId: 'invalid' }]) {
    assert.equal((await api('/api/flags', { method: 'POST', token: attendee.token, body: { ...body, ...changes } })).status, 400);
  }
  assert.equal((await api('/api/flags', { method: 'POST', token: attendee.token, body: { ...body, reason: 'cancelled_without_notice' } })).status, 201);
});

test('no-show rejects a recorded check-in even when ticket status is inconsistent', { timeout: 15_000 }, async () => {
  const { organizer, event, ticketType } = await makeEvent({ startsAt: new Date(Date.now() - 60_000) });
  const attendee = await makeUser('attendee');
  const booking = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
  assert.equal(booking.status, 201);
  await models.Ticket.updateOne({ bookingId: booking.body.id }, { $set: { checkedInAt: new Date(), status: 'issued' } });
  const result = await api('/api/flags', { method: 'POST', token: organizer.token, body: {
    eventId: String(event._id), reportedUserId: String(attendee.user._id), direction: 'organizer_to_attendee', reason: 'no_show',
  } });
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'NO_SHOW_NOT_ELIGIBLE');
  assert.equal(await models.Flag.countDocuments({ eventId: event._id }), 0);
});

test('no-show checks all confirmed bookings and rejects cancelled, checked-in and premature cases', async () => {
  const { organizer, event, ticketType } = await makeEvent({ startsAt: new Date(Date.now() - 7_200_000) });
  const attendee = await makeUser('attendee');
  const other = await makeUser('organizer');
  const first = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
  const second = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
  const body = { eventId: String(event._id), reportedUserId: String(attendee.user._id), bookingId: first.body.id, direction: 'organizer_to_attendee', reason: 'no_show' };
  assert.equal((await api('/api/flags', { method: 'POST', token: other.token, body })).status, 403);
  await models.Event.updateOne({ _id: event._id }, { $set: { startsAt: new Date(Date.now() + 60_000) } });
  assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body })).status, 409);
  await models.Event.updateOne({ _id: event._id }, { $set: { startsAt: new Date(Date.now() - 1) } });
  for (const details of [undefined, '', '  ', 'Did not attend']) {
    const response = await api('/api/flags', { method: 'POST', token: organizer.token, body: { ...body, details } });
    assert.equal(response.status, 201);
    assert.equal(response.body.details, details?.trim() ?? '');
  }
  for (const details of [null, 1, 'x'.repeat(1201)]) {
    assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body: { ...body, details } })).status, 400);
  }
  assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: organizer.token, body: { ticketCode: second.body.tickets[0].ticketCode } })).status, 200);
  assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body })).status, 409);
  await models.Ticket.updateMany({ eventId: event._id }, { $set: { status: 'issued' } });
  await models.Booking.updateMany({ eventId: event._id }, { $set: { status: 'cancelled' } });
  assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body })).status, 409);
  await models.Booking.updateMany({ eventId: event._id }, { $set: { status: 'confirmed' } });
  await api(`/api/events/${event._id}/cancel`, { method: 'PATCH', token: organizer.token });
  assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body })).status, 409);
});

test('comment summaries isolate events, handle empty input and contain provider failures', async () => {
  const { createServer } = await import('node:http');
  const oldEnv = Object.fromEntries(['SUMMARY_API_URL', 'SUMMARY_API_KEY', 'SUMMARY_MODEL'].map((key) => [key, process.env[key]]));
  const attendee = await makeUser('attendee');
  const { organizer, event } = await makeEvent();
  const { event: other } = await makeEvent();
  const path = `/api/events/${event._id}/comments/summary`;
  let received;
  let mode = 'ok';
  const provider = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    received = JSON.parse(text);
    assert.equal(req.headers.authorization, 'Bearer test-only-key');
    res.setHeader('content-type', 'application/json');
    if (mode === 'error') { res.statusCode = 500; res.end('{"secret":"never expose"}'); }
    else if (mode === 'invalid') res.end('{}');
    else res.end(JSON.stringify({ choices: [{ message: { content: 'Attendees enjoyed the event.' } }] }));
  });
  await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
  try {
    assert.equal((await api(path)).status, 401);
    assert.equal((await api(path, { token: organizer.token })).status, 403);
    const empty = await api(path, { token: attendee.token });
    assert.equal(empty.status, 200);
    assert.equal(empty.body.commentCount, 0);
    assert.equal(empty.body.summary, '');
    await models.Comment.create([{ eventId: event._id, attendeeId: attendee.user._id, text: 'Enjoyed the event' }, { eventId: other._id, attendeeId: attendee.user._id, text: 'OTHER EVENT PRIVATE CONTEXT' }]);
    delete process.env.SUMMARY_API_URL;
    assert.equal((await api(path, { token: attendee.token })).status, 503);
    process.env.SUMMARY_API_URL = `http://127.0.0.1:${provider.address().port}`;
    process.env.SUMMARY_API_KEY = 'test-only-key';
    process.env.SUMMARY_MODEL = 'test-model';
    const summarized = await api(path, { token: attendee.token });
    assert.equal(summarized.status, 200);
    assert.equal(summarized.body.commentCount, 1);
    assert.deepEqual(JSON.parse(received.messages[1].content), ['Enjoyed the event']);
    assert.equal(summarized.body.summary, 'Attendees enjoyed the event.');
    mode = 'error';
    const failed = await api(path, { token: attendee.token });
    assert.equal(failed.status, 502);
    assert.equal(failed.body.error.code, 'SUMMARY_PROVIDER_ERROR');
    assert.ok(!JSON.stringify(failed.body).includes('never expose'));
    mode = 'invalid';
    assert.equal((await api(path, { token: attendee.token })).status, 502);
  } finally {
    await new Promise((resolve) => provider.close(resolve));
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('invalid JSON, invalid booking references and role violations return controlled errors', async () => {
  const { organizer, event, ticketType } = await makeEvent();
  const attendee = await makeUser('attendee');
  const malformed = await fetch(`${baseUrl}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, 'VALIDATION_ERROR');
  const body = bookingBody(event, ticketType);
  assert.equal((await api('/api/bookings', { method: 'POST', token: organizer.token, body })).status, 403);
  assert.equal((await api('/api/bookings', { method: 'POST', token: attendee.token, body: { ...body, simulatedCheckoutAccepted: false } })).status, 400);
  assert.equal((await api('/api/bookings', { method: 'POST', token: attendee.token, body: { ...body, quantity: 21 } })).status, 400);
  assert.equal((await api('/api/bookings', { method: 'POST', token: attendee.token, body: { ...body, eventId: String(new mongoose.Types.ObjectId()) } })).status, 404);
  const { ticketType: foreignType } = await makeEvent();
  assert.equal((await api('/api/bookings', { method: 'POST', token: attendee.token, body: { ...body, ticketTypeId: String(foreignType._id) } })).status, 404);
  assert.equal(await soldCountOf(ticketType), 0);
  assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: attendee.token, body: { ticketCode: 'unknown' } })).status, 403);
  assert.equal((await api('/api/tickets/check-in', { method: 'POST', token: organizer.token, body: { ticketCode: 'unknown' } })).status, 404);
});

test('ticket-type creation and editing racing cancellation leave a cancelled, immutable event', async () => {
  for (const operation of ['create', 'edit']) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { organizer, event, ticketType } = await makeEvent();
      const eventPath = `/api/events/${event._id}`;
      const typePath = `${eventPath}/ticket-types${operation === 'edit' ? `/${ticketType._id}` : ''}`;
      const body = operation === 'edit' ? { capacity: 12 } : { name: 'Additional', pricePiasters: 200, capacity: 2 };
      const method = operation === 'edit' ? 'PATCH' : 'POST';
      const [write, cancel] = await Promise.all([
        api(typePath, { method, token: organizer.token, body }),
        api(`${eventPath}/cancel`, { method: 'PATCH', token: organizer.token }),
      ]);
      assert.equal(cancel.status, 200);
      assert.ok([operation === 'edit' ? 200 : 201, 409].includes(write.status), JSON.stringify(write.body));
      assert.equal((await models.Event.findById(event._id)).status, 'cancelled');
      if (operation === 'create') assert.equal(await models.TicketType.countDocuments({ eventId: event._id, name: body.name }), write.status === 201 ? 1 : 0);
      else assert.equal((await models.TicketType.findById(ticketType._id)).capacity, write.status === 200 ? 12 : 10);
      assert.equal((await api(typePath, { method, token: organizer.token, body })).status, 409);
    }
  }
});

test('no-show reports racing check-in or event cancellation preserve eligibility at commit', async () => {
  for (const competingOperation of ['check-in', 'cancel']) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { organizer, event, ticketType } = await makeEvent({ startsAt: new Date(Date.now() - 60_000) });
      const attendee = await makeUser('attendee');
      const booking = await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
      const body = { eventId: String(event._id), reportedUserId: String(attendee.user._id), direction: 'organizer_to_attendee', reason: 'no_show', details: 'No attendance recorded' };
      const other = competingOperation === 'check-in'
        ? api('/api/tickets/check-in', { method: 'POST', token: organizer.token, body: { ticketCode: booking.body.tickets[0].ticketCode } })
        : api(`/api/events/${event._id}/cancel`, { method: 'PATCH', token: organizer.token });
      const [flag, competing] = await Promise.all([api('/api/flags', { method: 'POST', token: organizer.token, body }), other]);
      assert.equal(competing.status, 200);
      assert.ok([201, 409].includes(flag.status), JSON.stringify(flag.body));
      assert.equal(await models.Flag.countDocuments({ eventId: event._id }), flag.status === 201 ? 1 : 0);
      assert.equal((await api('/api/flags', { method: 'POST', token: organizer.token, body })).status, 409);
    }
  }
});

test('oversized JSON returns a controlled 413 without reaching authentication', async () => {
  const result = await api('/api/auth/login', { method: 'POST', body: { email: 'large@example.test', password: 'x'.repeat(70_000) } });
  assert.equal(result.status, 413);
  assert.deepEqual(result.body, { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } });
});

test('unknown feedback request fields are rejected without creating reports', async () => {
  const { organizer, event, ticketType } = await makeEvent({ startsAt: new Date(Date.now() - 60_000) });
  const attendee = await makeUser('attendee');
  await api('/api/bookings', { method: 'POST', token: attendee.token, body: bookingBody(event, ticketType) });
  const body = { eventId: String(event._id), reportedUserId: String(attendee.user._id), direction: 'organizer_to_attendee', reason: 'no_show', details: 'No attendance recorded' };
  const result = await api('/api/flags', { method: 'POST', token: organizer.token, body: { ...body, extra: true } });
  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, 'VALIDATION_ERROR');
  assert.equal(await models.Flag.countDocuments({ eventId: event._id }), 0);
  for (const [path, payload] of [
    [`/api/events/${event._id}/ratings`, { score: 5, attendeeId: String(organizer.user._id) }],
    [`/api/events/${event._id}/comments`, { text: 'Feedback', eventId: String(new mongoose.Types.ObjectId()) }],
  ]) assert.equal((await api(path, { method: 'POST', token: attendee.token, body: payload })).status, 400);
});

test('application entry point starts with isolated configuration and initializes indexes', { timeout: 20_000 }, async (t) => {
  const { spawn } = await import('node:child_process');
  const { createServer } = await import('node:net');
  const { once } = await import('node:events');
  const reservation = createServer();
  await new Promise((resolve) => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: String(port), MONGODB_URI: memoryServer.getUri('startup_test'), JWT_SECRET: process.env.JWT_SECRET, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const closed = once(child, 'close');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await closed;
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Startup did not become ready')), 15_000);
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('Tickets OK API at')) { clearTimeout(timer); resolve(); }
    });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`API exited before readiness: ${code}`)); });
  });
  assert.ok(output.includes('MongoDB connected'));
  const health = await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
  const database = mongoose.connection.client.db('startup_test');
  for (const [collection, keys] of [
    ['users', { email: 1 }],
    ['tickets', { ticketCode: 1 }],
    ['ratings', { eventId: 1, attendeeId: 1 }],
    ['tickettypes', { eventId: 1, name: 1 }],
  ]) {
    const indexes = await database.collection(collection).indexes();
    assert.ok(indexes.some((index) => index.unique && JSON.stringify(index.key) === JSON.stringify(keys)), collection);
  }
});

test('application startup refuses an invalid signing secret before connecting', async () => {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, MONGODB_URI: memoryServer.getUri('invalid_startup_test'), JWT_SECRET: 'invalid', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const [code] = await once(child, 'close');
  assert.equal(code, 1);
  assert.ok(output.includes('Startup failed:'));
  assert.ok(!output.includes('MongoDB connected'));
});
