import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../../attendee-web/src/App.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const tokenKey = 'tickets_ok_access_token';
const eventId = '68ae00000000000000000001';
const secondEventId = '68ae00000000000000000002';
const organizerId = '68aa00000000000000000001';
const attendeeId = '68ab00000000000000000001';
const generalId = '68ad00000000000000000001';
const vipId = '68ad00000000000000000002';
const bookingId = '68af00000000000000000001';
const secondBookingId = '68af00000000000000000002';
const firstCode = 'a'.repeat(48);
const secondCode = 'b'.repeat(48);
const future = new Date(Date.now() + 14 * 86400000).toISOString();
const past = new Date(Date.now() - 86400000).toISOString();
const attendee = { id: attendeeId, role: 'attendee', fullName: 'Booking Attendee', email: 'bookings@example.test' };
const makeEvent = (overrides = {}) => ({
  id: eventId, organizerId, title: 'Cairo Jazz Night', description: 'An evening of live jazz.', category: 'Music',
  startsAt: future, venue: 'Cairo Opera House', imageUrl: 'https://example.test/jazz.jpg', status: 'published', cancelledAt: null,
  ticketTypes: [
    { id: generalId, name: 'General', pricePiasters: 25000, capacity: 30, soldCount: 2, available: 28 },
    { id: vipId, name: 'VIP', pricePiasters: 60000, capacity: 20, soldCount: 2, available: 18 },
  ],
  ...overrides,
});
const makeBooking = (overrides = {}) => ({
  id: bookingId, attendeeId, eventId, ticketTypeId: vipId, quantity: 2,
  unitPricePiasters: 60000, totalPiasters: 120000, status: 'confirmed', checkoutMethod: 'simulated',
  tickets: [
    { id: 'ticket-a', bookingId, ticketCode: firstCode, status: 'issued', checkedInAt: null },
    { id: 'ticket-b', bookingId, ticketCode: secondCode, status: 'issued', checkedInAt: null },
  ],
  ...overrides,
});

let state;
const calls = [];
const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
const failure = (status, code, message) => json(status, { error: { code, message } });
function reset() {
  state = {
    user: attendee, events: [makeEvent(), makeEvent({ id: secondEventId, title: 'Alexandria Concert' })], bookings: [makeBooking()],
    bookingError: null, cancelError: null, qrErrors: new Map(), eventErrors: new Map(), deferred: new Map(),
  };
  calls.length = 0;
}

window.fetch = async (input, options = {}) => {
  const url = new URL(String(input), 'http://localhost:4000');
  const path = url.pathname;
  const method = options.method || 'GET';
  const body = options.body ? JSON.parse(options.body) : undefined;
  calls.push({ path, method, body, authorization: options.headers?.Authorization, signal: options.signal });
  if (path === '/api/auth/me') return json(200, { user: state.user });
  if (path === '/api/auth/login') return json(200, { user: state.user, accessToken: 'm4-login-token' });
  if (state.deferred.has(`${method} ${path}`)) return state.deferred.get(`${method} ${path}`);
  if (path === '/api/bookings/my') return state.bookingError || json(200, { items: state.bookings });
  if (path === '/api/events') return json(200, { items: state.events.filter((event) => event.status === 'published') });
  let match = path.match(/^\/api\/events\/([^/]+)\/ratings$/);
  if (match) return json(200, { items: [] });
  match = path.match(/^\/api\/events\/([^/]+)\/comments$/);
  if (match) return json(200, { items: [{ id: 'comment', attendeeId: 'other-attendee', text: 'Excellent event.', createdAt: future }] });
  match = path.match(/^\/api\/events\/([^/]+)\/comments\/summary$/);
  if (match) return json(200, { eventId: match[1], commentCount: 1, summary: 'Attendees enjoyed this event.' });
  match = path.match(/^\/api\/events\/([^/]+)$/);
  if (match) {
    if (state.eventErrors.has(match[1])) return state.eventErrors.get(match[1]);
    const event = state.events.find((item) => item.id === match[1]);
    return event ? json(200, event) : failure(404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  match = path.match(/^\/api\/qr\/tickets\/([^/]+)$/);
  if (match) {
    const code = match[1];
    if (state.qrErrors.has(code)) return state.qrErrors.get(code);
    const ticket = state.bookings.flatMap((booking) => booking.tickets).find((item) => item.ticketCode === code);
    return ticket ? json(200, { ticketId: ticket.id, ticketCode: code, eventId, format: 'TKOK1', payload: `TKOK1.${code}.signed-value` })
      : failure(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }
  match = path.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
  if (match && method === 'PATCH') {
    if (state.cancelError) return state.cancelError;
    const booking = state.bookings.find((item) => item.id === match[1]);
    if (!booking) return failure(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    booking.status = 'cancelled';
    booking.cancelledAt = new Date().toISOString();
    booking.tickets.forEach((ticket) => { ticket.status = 'void'; });
    return json(200, { id: booking.id, status: booking.status, cancelledAt: booking.cancelledAt });
  }
  if (path === '/api/bookings' && method === 'POST') {
    const event = state.events.find((item) => item.id === body.eventId);
    const type = event.ticketTypes.find((item) => item.id === body.ticketTypeId);
    const booking = makeBooking({
      eventId: event.id, ticketTypeId: type.id, quantity: body.quantity, unitPricePiasters: type.pricePiasters,
      totalPiasters: body.quantity * type.pricePiasters,
      tickets: Array.from({ length: body.quantity }, (_, index) => ({ id: `checkout-ticket-${index}`, bookingId, ticketCode: String(index).padStart(48, 'c'), status: 'issued', checkedInAt: null })),
    });
    state.bookings = [booking];
    return json(201, booking);
  }
  if (path === '/api/flags' && method === 'POST') return json(201, { id: 'report-1', reporterId: attendeeId, ...body });
  return failure(404, 'NOT_FOUND', `Unexpected ${method} ${path}`);
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = async (ms = 25) => act(async () => { await pause(ms); });
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const byText = (selector, value) => [...document.querySelectorAll(selector)].find((element) => element.textContent.trim().includes(value));
const patchCalls = () => calls.filter((call) => call.method === 'PATCH');
const qrCalls = () => calls.filter((call) => call.path.startsWith('/api/qr/tickets/'));
async function waitFor(check, label) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > 3500) throw new Error(`Timed out waiting for ${label}: ${text().slice(0, 1000)}`);
    await flush();
  }
}
async function click(element) {
  if (!element) throw new Error('Expected control was not rendered');
  await act(async () => { element.click(); });
  await flush();
}
async function typeInto(element, value) {
  if (!element) throw new Error('Expected field was not rendered');
  await act(async () => {
    const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await flush();
}
async function submit(form) {
  if (!form) throw new Error('Expected form was not rendered');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  await flush();
}
async function go(path) {
  await act(async () => {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new window.PopStateEvent('popstate'));
  });
  await flush();
}
let root;
async function mount(path = '/bookings', { guest = false, remember = false, user = attendee, prepare } = {}) {
  if (root) await act(async () => { root.unmount(); });
  reset();
  state.user = user;
  prepare?.();
  sessionStorage.clear();
  localStorage.clear();
  if (!guest) (remember ? localStorage : sessionStorage).setItem(tokenKey, 'm4-token');
  window.history.replaceState(null, '', path);
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(<App />); });
  await flush();
}
const detailPath = (id = bookingId) => `/bookings/${id}`;
const detail = () => document.querySelector('.detail-grid');
async function loadedDetails() {
  await waitFor(() => detail() && text().includes(bookingId), 'booking details');
}
function assertJwt(path, token = 'm4-token') {
  if (!calls.some((call) => call.path === path && call.authorization === `Bearer ${token}`)) throw new Error(`Shared JWT missing from ${path}`);
}
const results = [];
async function check(name, run) {
  try {
    await run();
    results.push([name, true]);
  } catch (error) {
    results.push([name, false, String(error.message).slice(0, 1200)]);
  }
}

window.__runM4 = async () => {
  await check('guest booking deep links remain protected by M1 authentication', async () => {
    await mount(detailPath(), { guest: true });
    await waitFor(() => text().includes('Sign in to your account'), 'guest sign-in');
    if (detail() || calls.some((call) => call.path.startsWith('/api/bookings'))) throw new Error('Guest accessed booking data');
  });

  await check('organizer sessions cannot access attendee booking screens', async () => {
    await mount('/bookings', { user: { ...attendee, role: 'organizer' } });
    await waitFor(() => text().includes('Sign in to your account'), 'role protection');
    if (sessionStorage.getItem(tokenKey) || calls.some((call) => call.path === '/api/bookings/my')) throw new Error('Wrong-role session accessed attendee bookings');
  });

  await check('Remember Me booking lists use the shared JWT and resolve the booked ticket type', async () => {
    await mount('/bookings', { remember: true });
    await waitFor(() => document.querySelector('.booking-list') && text().includes('VIP'), 'booking history');
    if (!text().includes('Cairo Jazz Night') || !text().includes('1,200.00 EGP') && !text().includes('1200.00 EGP')) throw new Error('Booking event, selected type or stored total missing');
    assertJwt('/api/bookings/my');
    assertJwt(`/api/events/${eventId}`);
    if (localStorage.getItem(tokenKey) !== 'm4-token' || sessionStorage.getItem(tokenKey)) throw new Error('Booking list changed Remember Me storage');
  });

  await check('bookings for the same event share one metadata request', async () => {
    await mount('/bookings', { prepare: () => { state.bookings.push(makeBooking({ id: secondBookingId })); } });
    await waitFor(() => document.querySelectorAll('.booking-row').length === 2, 'both bookings');
    if (calls.filter((call) => call.path === `/api/events/${eventId}`).length !== 1) throw new Error('Event metadata fetched repeatedly per booking');
  });

  await check('list detail links use the existing React Router without hashes', async () => {
    await mount('/bookings');
    await waitFor(() => document.querySelector('.booking-list'), 'booking list');
    await click(byText('.booking-list a', 'View details'));
    await loadedDetails();
    if (window.location.pathname !== detailPath() || window.location.hash) throw new Error('Booking link bypassed React Router');
  });

  await check('booking details refresh directly from authenticated backend data', async () => {
    await mount(detailPath());
    await loadedDetails();
    if (!text().includes('VIP') || !text().includes('Simulated checkout')) throw new Error('Direct URL missed booked type or checkout metadata');
    assertJwt('/api/bookings/my');
  });

  await check('each issued ticket requests its own signed payload and renders a distinct QR', async () => {
    await mount(detailPath());
    await loadedDetails();
    await waitFor(() => document.querySelectorAll('svg').length === 2, 'two ticket QRs');
    const codes = new Set(qrCalls().map((call) => call.path.split('/').pop()));
    if (codes.size !== 2 || !codes.has(firstCode) || !codes.has(secondCode)) throw new Error('Ticket QR identities were collapsed');
    const svgs = [...document.querySelectorAll('svg')];
    if (svgs[0].innerHTML === svgs[1].innerHTML) throw new Error('Individual ticket QRs encode the same payload');
    if (!text().includes(firstCode) || !text().includes(secondCode)) throw new Error('Individual ticket codes missing');
    assertJwt(`/api/qr/tickets/${firstCode}`);
    assertJwt(`/api/qr/tickets/${secondCode}`);
  });

  await check('used and void tickets retain their status without usable QRs', async () => {
    await mount(detailPath(), { prepare: () => {
      state.bookings[0].tickets[0].status = 'used';
      state.bookings[0].tickets[0].checkedInAt = past;
      state.bookings[0].tickets[1].status = 'void';
    } });
    await loadedDetails();
    if (qrCalls().length || document.querySelector('svg') || !text().includes('Checked in') || !text().includes('Invalid (cancelled)')) throw new Error('Unusable ticket status or QR eligibility incorrect');
  });

  await check('cancelled bookings and organizer-cancelled events have no usable ticket QRs', async () => {
    for (const kind of ['booking', 'event']) {
      await mount(detailPath(), { prepare: () => {
        if (kind === 'booking') state.bookings[0].status = 'cancelled';
        else state.events[0].status = 'cancelled';
      } });
      await loadedDetails();
      if (qrCalls().length || document.querySelector('svg')) throw new Error(`${kind} cancellation exposed a usable QR`);
    }
  });

  await check('QR eligibility conflicts are visible without drawing a rejected payload', async () => {
    await mount(detailPath(), { prepare: () => { state.qrErrors.set(firstCode, failure(409, 'TICKET_NOT_ELIGIBLE', 'Ticket is no longer eligible')); } });
    await loadedDetails();
    await waitFor(() => text().includes('can no longer be used'), 'QR unavailable state');
    if (document.querySelectorAll('svg').length !== 1) throw new Error('Rejected QR was still displayed');
  });

  await check('temporary QR errors support retry through the same authenticated client', async () => {
    await mount(detailPath(), { prepare: () => { state.qrErrors.set(firstCode, failure(503, 'UNAVAILABLE', 'QR service unavailable')); } });
    await loadedDetails();
    await waitFor(() => text().includes('QR service unavailable'), 'QR failure');
    state.qrErrors.delete(firstCode);
    await click(byText('button', 'Try again'));
    await waitFor(() => document.querySelectorAll('svg').length === 2, 'QR retry');
    assertJwt(`/api/qr/tickets/${firstCode}`);
  });

  await check('booking cancellation waits for explicit confirmation and can be declined', async () => {
    await mount(detailPath());
    await loadedDetails();
    await click(byText('button', 'Cancel booking'));
    await waitFor(() => document.querySelector('[role="alertdialog"], [role="dialog"]'), 'cancellation confirmation');
    if (patchCalls().length) throw new Error('Booking was cancelled before confirmation');
    await click(byText('button', 'Keep booking'));
    if (patchCalls().length || document.querySelector('[role="alertdialog"], [role="dialog"]')) throw new Error('Declining cancellation changed the booking');
  });

  await check('confirmed cancellation sends one PATCH and reloads cancelled ticket state', async () => {
    await mount(detailPath());
    await loadedDetails();
    await click(byText('button', 'Cancel booking'));
    await click(byText('button', 'Yes, cancel this booking'));
    await waitFor(() => text().includes('Booking cancelled') && text().includes('Invalid (cancelled)'), 'cancelled booking reload');
    if (patchCalls().length !== 1 || patchCalls()[0].path !== `/api/bookings/${bookingId}/cancel` || patchCalls()[0].body !== undefined) throw new Error('Cancellation API payload is incorrect');
    if (document.querySelector('svg') || byText('button', 'Cancel booking')) throw new Error('Cancelled ticket actions remained available');
    assertJwt(`/api/bookings/${bookingId}/cancel`);
  });

  await check('a cancellation conflict does not show a false success', async () => {
    await mount(detailPath(), { prepare: () => { state.cancelError = failure(409, 'TICKETS_NOT_CANCELLABLE', 'One or more tickets were already used'); } });
    await loadedDetails();
    await click(byText('button', 'Cancel booking'));
    await click(byText('button', 'Yes, cancel this booking'));
    await waitFor(() => text().includes('One or more tickets were already used'), 'cancellation conflict');
    if (state.bookings[0].status !== 'confirmed' || text().includes('Booking cancelled.')) throw new Error('Rejected cancellation was shown as successful');
  });

  await check('used tickets and started published events do not offer cancellation', async () => {
    for (const kind of ['used', 'started']) {
      await mount(detailPath(), { prepare: () => {
        if (kind === 'used') state.bookings[0].tickets[0].status = 'used';
        else state.events[0].startsAt = past;
      } });
      await loadedDetails();
      if (byText('button', 'Cancel booking')) throw new Error(`${kind} booking incorrectly offered cancellation`);
    }
  });

  await check('a cancelled event still allows eligible booking cancellation after its former start', async () => {
    await mount(detailPath(), { prepare: () => { state.events[0].status = 'cancelled'; state.events[0].startsAt = past; } });
    await loadedDetails();
    if (!byText('button', 'Cancel booking')) throw new Error('Cancelled-event booking cannot be cancelled');
  });

  await check('missing event metadata is shown honestly and does not assume a published event', async () => {
    await mount(detailPath(), { prepare: () => { state.eventErrors.set(eventId, failure(404, 'EVENT_NOT_FOUND', 'Event removed')); } });
    await loadedDetails();
    if (!text().includes('Event unavailable') || byText('button', 'Cancel booking') || document.querySelector('svg') || text().includes('Published')) throw new Error('Missing metadata was treated as a valid published event');
  });

  await check('missing ticket-type metadata keeps the booking totals and marks the type unavailable', async () => {
    await mount('/bookings', { prepare: () => { state.events[0].ticketTypes = []; } });
    await waitFor(() => document.querySelector('.booking-list'), 'booking list without type');
    if (!text().includes('Ticket type unavailable') || !text().includes('1,200.00 EGP') && !text().includes('1200.00 EGP')) throw new Error('Missing ticket type fabricated a name or lost stored totals');
  });

  await check('booking history handles empty and missing booking data', async () => {
    await mount('/bookings', { prepare: () => { state.bookings = []; } });
    await waitFor(() => text().includes('No bookings yet'), 'empty history');
    await go(detailPath());
    await waitFor(() => text().includes('Booking not found'), 'missing booking');
    if (detail() || document.querySelector('svg')) throw new Error('Missing booking fabricated detail data');
  });

  await check('history loading and backend failures have a recoverable retry state', async () => {
    let resolveBookings;
    const pending = new Promise((resolve) => { resolveBookings = resolve; });
    await mount('/bookings', { prepare: () => { state.deferred.set('GET /api/bookings/my', pending); } });
    await waitFor(() => text().includes('Loading your bookings'), 'history loading');
    await act(async () => { resolveBookings(failure(503, 'UNAVAILABLE', 'Bookings are temporarily unavailable')); });
    await waitFor(() => text().includes('Bookings are temporarily unavailable'), 'history failure');
    state.deferred.delete('GET /api/bookings/my');
    await click(byText('button', 'Try again'));
    await waitFor(() => document.querySelector('.booking-list'), 'history retry');
  });

  await check('expired history and cancellation sessions invoke M1 logout and clear Remember Me', async () => {
    await mount('/bookings', { remember: true, prepare: () => { state.bookingError = failure(401, 'UNAUTHORIZED', 'Session expired'); } });
    await waitFor(() => text().includes('Sign in to your account'), 'history 401 logout');
    if (localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey)) throw new Error('Expired history retained stored session');
    await mount(detailPath(), { remember: true, prepare: () => { state.cancelError = failure(401, 'UNAUTHORIZED', 'Session expired'); } });
    await loadedDetails();
    await click(byText('button', 'Cancel booking'));
    await click(byText('button', 'Yes, cancel this booking'));
    await waitFor(() => text().includes('Sign in to your account'), 'cancellation 401 logout');
    if (localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey) || detail()) throw new Error('Expired cancellation retained protected details');
  });

  await check('My Tickets navigation exposes all individual ticket QRs without another router', async () => {
    await mount('/bookings');
    await waitFor(() => byText('nav a', 'My Tickets'), 'ticket navigation');
    await click(byText('nav a', 'My Tickets'));
    await waitFor(() => window.location.pathname === '/tickets' && document.querySelectorAll('svg').length === 2, 'ticket view');
    if (window.location.hash || !text().includes('VIP')) throw new Error('Ticket view lost router or ticket type metadata');
  });

  await check('a late booking load cannot replace the next directly navigated booking', async () => {
    let resolveFirst;
    const first = new Promise((resolve) => { resolveFirst = resolve; });
    await mount(detailPath(), { prepare: () => {
      state.bookings.push(makeBooking({ id: secondBookingId, eventId: secondEventId }));
      state.deferred.set('GET /api/bookings/my', first);
    } });
    await waitFor(() => calls.some((call) => call.path === '/api/bookings/my'), 'first booking load');
    state.deferred.delete('GET /api/bookings/my');
    await go(detailPath(secondBookingId));
    await waitFor(() => detail()?.querySelector('code')?.textContent === secondBookingId && text().includes('Alexandria Concert'), 'next booking');
    await act(async () => { resolveFirst(json(200, { items: [makeBooking()] })); });
    await flush();
    if (detail()?.querySelector('code')?.textContent !== secondBookingId || !text().includes('Alexandria Concert')) throw new Error('Late data from the previous booking replaced the current detail');
  });

  await check('duplicate cancellation clicks and a late result cannot affect the next booking', async () => {
    let resolveCancel;
    const pending = new Promise((resolve) => { resolveCancel = resolve; });
    await mount(detailPath(), { prepare: () => {
      state.bookings.push(makeBooking({ id: secondBookingId, eventId: secondEventId }));
      state.deferred.set(`PATCH /api/bookings/${bookingId}/cancel`, pending);
    } });
    await loadedDetails();
    await click(byText('button', 'Cancel booking'));
    const confirm = byText('button', 'Yes, cancel this booking');
    await act(async () => { confirm.click(); confirm.click(); });
    await waitFor(() => patchCalls().length === 1, 'single pending cancellation');
    await go(detailPath(secondBookingId));
    await waitFor(() => detail()?.querySelector('code')?.textContent === secondBookingId, 'second booking after cancellation');
    const requestsBefore = calls.filter((call) => call.path === '/api/bookings/my').length;
    await act(async () => { resolveCancel(json(200, { id: bookingId, status: 'cancelled' })); });
    await flush();
    if (patchCalls().length !== 1 || detail()?.querySelector('code')?.textContent !== secondBookingId || text().includes('Booking cancelled.')) throw new Error('Old or duplicated cancellation affected the current booking');
    if (calls.filter((call) => call.path === '/api/bookings/my').length !== requestsBefore) throw new Error('Old cancellation reloaded the new booking');
  });

  await check('M3 checkout leads to its backend booking details and per-ticket QRs', async () => {
    await mount(`/events/${eventId}/checkout`, { remember: true });
    await waitFor(() => document.querySelector('.m3-checkout input[name="ticketType"]'), 'M3 checkout');
    await click(document.querySelector('.m3-checkbox input'));
    await click(document.querySelector('button[aria-label="Increase General"]'));
    await submit(document.querySelector('form.m3-checkout'));
    await waitFor(() => window.location.pathname === detailPath() && detail() && document.querySelectorAll('svg').length === 2, 'checkout booking details');
    const posts = calls.filter((call) => call.method === 'POST' && call.path === '/api/bookings');
    if (posts.length !== 1 || posts[0].body.quantity !== 2 || posts[0].body.simulatedCheckoutAccepted !== true || !text().includes('General')) throw new Error('M3 checkout contract or booking type changed');
    assertJwt('/api/bookings');
  });

  await check('booking event links preserve the M5 event, organizer and optional booking references', async () => {
    await mount(detailPath());
    await loadedDetails();
    await click(byText('a', 'View event page'));
    await waitFor(() => window.location.pathname === `/events/${eventId}` && byText('button', 'Report organizer'), 'M3 event with M5');
    await click(byText('button', 'Report organizer'));
    await click(document.querySelector('input[value="misrepresented_event"]'));
    await typeInto(document.querySelector('.fb-flag textarea'), 'The booked event differed from the advertised details.');
    await submit(document.querySelector('.fb-flag form'));
    await waitFor(() => calls.some((call) => call.path === '/api/flags'), 'M5 booking report');
    const report = calls.find((call) => call.path === '/api/flags');
    if (report.body.eventId !== eventId || report.body.reportedUserId !== organizerId || report.body.bookingId !== bookingId) throw new Error('M5 booking references were lost through the event link');
    assertJwt('/api/flags');
  });

  await act(async () => { root?.unmount(); });
  return results;
};
