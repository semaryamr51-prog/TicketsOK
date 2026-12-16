import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../../attendee-web/src/App.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const tokenKey = 'tickets_ok_access_token';
const eventId = '68ae00000000000000000001';
const secondEventId = '68ae00000000000000000002';
const cancelledEventId = '68ae00000000000000000003';
const organizerId = '68aa00000000000000000001';
const attendeeId = '68ab00000000000000000001';
const ticketTypeId = '68ad00000000000000000001';
const soldOutId = '68ad00000000000000000002';
const freeTypeId = '68ad00000000000000000003';
const bookingId = '68af00000000000000000001';
const future = new Date(Date.now() + 14 * 86400000).toISOString();
const attendee = { id: attendeeId, role: 'attendee', fullName: 'Attendee One', email: 'attendee@example.test' };
const makeEvent = (overrides = {}) => ({
  id: eventId, organizerId, title: 'Cairo Jazz Night', description: 'A live jazz concert.', category: 'Music',
  startsAt: future, venue: 'Cairo Opera House', imageUrl: 'https://example.test/jazz.jpg', status: 'published', cancelledAt: null,
  ticketTypes: [
    { id: ticketTypeId, name: 'General', pricePiasters: 25000, capacity: 30, soldCount: 2, available: 28 },
    { id: soldOutId, name: 'VIP', pricePiasters: 60000, capacity: 4, soldCount: 4, available: 0 },
  ],
  ...overrides,
});

let state;
const calls = [];
const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
const failure = (status, code, message) => json(status, { error: { code, message } });
function reset() {
  state = {
    user: attendee,
    events: [makeEvent(), makeEvent({ id: secondEventId, title: 'Technology Meetup', category: 'Technology', ticketTypes: [{ id: freeTypeId, name: 'Free admission', pricePiasters: 0, capacity: 2, soldCount: 0, available: 2 }] })],
    listError: null, eventError: null, bookingError: null,
    bookings: [{ id: bookingId, attendeeId, eventId, ticketTypeId, quantity: 1, unitPricePiasters: 25000, totalPiasters: 25000, status: 'confirmed', checkoutMethod: 'simulated', tickets: [{ id: 'initial-ticket', bookingId, ticketCode: 'a'.repeat(48), status: 'issued', checkedInAt: null }] }],
    deferred: new Map(),
    comments: [{ id: 'comment-1', attendeeId: 'another-attendee', text: 'Excellent jazz performances.', createdAt: future }],
  };
  calls.length = 0;
}

window.fetch = async (input, options = {}) => {
  const url = new URL(String(input), 'http://localhost:4000');
  const path = url.pathname;
  const method = options.method || 'GET';
  const body = options.body ? JSON.parse(options.body) : undefined;
  calls.push({ path, url, method, body, authorization: options.headers?.Authorization, signal: options.signal });
  if (path === '/api/auth/me') return json(200, { user: state.user });
  if (path === '/api/auth/login') return json(200, { user: state.user, accessToken: 'm3-login-token' });
  if (state.deferred.has(`${method} ${path}`)) return state.deferred.get(`${method} ${path}`);
  if (path === '/api/events') {
    if (state.listError) return state.listError;
    const search = url.searchParams.get('search')?.toLowerCase() || '';
    const category = url.searchParams.get('category') || '';
    const date = url.searchParams.get('date') || '';
    const items = state.events.filter((event) => event.status === 'published'
      && (!search || `${event.title} ${event.description}`.toLowerCase().includes(search))
      && (!category || event.category === category)
      && (!date || event.startsAt.slice(0, 10) === date));
    return json(200, { items });
  }
  let match = path.match(/^\/api\/events\/([^/]+)\/ratings$/);
  if (match) return json(200, { items: [{ id: 'rating-1', attendeeId: 'another-attendee', eventId: match[1], score: 4 }] });
  match = path.match(/^\/api\/events\/([^/]+)\/comments$/);
  if (match) return json(200, { items: state.comments });
  match = path.match(/^\/api\/events\/([^/]+)\/comments\/summary$/);
  if (match) return json(200, { eventId: match[1], commentCount: state.comments.length, summary: 'Attendees enjoyed the jazz performances.', generatedAt: future });
  match = path.match(/^\/api\/events\/([^/]+)$/);
  if (match) {
    if (state.eventError) return state.eventError;
    const event = state.events.find((item) => item.id === match[1]);
    return event ? json(200, event) : failure(404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  if (path === '/api/flags') return json(201, { id: 'flag-1', reporterId: attendeeId, ...body });
  if (path === '/api/bookings/my') return json(200, { items: state.bookings });
  match = path.match(/^\/api\/qr\/tickets\/([^/]+)$/);
  if (match) return json(200, { ticketCode: match[1], payload: `TKOK1.${match[1]}.m3-test-signature` });
  if (path === '/api/bookings' && method === 'POST') {
    if (state.bookingError) return state.bookingError;
    const event = state.events.find((item) => item.id === body.eventId);
    const type = event.ticketTypes.find((item) => item.id === body.ticketTypeId);
    const booking = {
      id: bookingId, attendeeId, eventId: event.id, ticketTypeId: type.id, quantity: body.quantity,
      unitPricePiasters: type.pricePiasters, totalPiasters: type.pricePiasters * body.quantity, status: 'confirmed', checkoutMethod: 'simulated',
      tickets: Array.from({ length: body.quantity }, (_, index) => ({ id: `ticket-${index}`, bookingId, ticketCode: String(index).padStart(48, 'a'), status: 'issued', checkedInAt: null })),
    };
    state.bookings = [booking];
    return json(201, booking);
  }
  return failure(404, 'NOT_FOUND', `Unexpected request ${method} ${path}`);
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = async (ms = 25) => act(async () => { await pause(ms); });
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const byText = (selector, value) => [...document.querySelectorAll(selector)].find((element) => element.textContent.trim().includes(value));
const posts = (path) => calls.filter((call) => call.method === 'POST' && call.path === path);
async function waitFor(check, label) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > 3000) throw new Error(`Timed out waiting for ${label}: ${text().slice(0, 750)}`);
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
    const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype
      : element.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  await flush();
}
async function submit(form) {
  if (!form) throw new Error('Expected form was not rendered');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  await flush();
}
async function go(path, routeState = null) {
  await act(async () => {
    window.history.pushState(routeState, '', path);
    window.dispatchEvent(new window.PopStateEvent('popstate', { state: routeState }));
  });
  await flush();
}
let root;
async function mount(path = '/events', { guest = false, remember = false, user = attendee, prepare, routeState = null } = {}) {
  if (root) await act(async () => { root.unmount(); });
  reset();
  state.user = user;
  prepare?.();
  localStorage.clear();
  sessionStorage.clear();
  if (!guest) (remember ? localStorage : sessionStorage).setItem(tokenKey, 'm3-token');
  window.history.replaceState(routeState ? { usr: routeState, key: 'm3-test', idx: 0 } : null, '', path);
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(<App />); });
  await flush();
}
const checkoutPath = (id = eventId) => `/events/${id}/checkout`;
const checkout = () => document.querySelector('form.m3-checkout');
const acceptance = () => document.querySelector('.m3-checkbox input[type="checkbox"]');
async function loadedCheckout() {
  await waitFor(() => checkout() && document.querySelector('input[name="ticketType"]'), 'ticket selection');
}
async function acceptCheckout() {
  await loadedCheckout();
  await click(acceptance());
}
async function applyFilters() {
  const form = document.querySelector('form.m3-filters') || document.querySelector('.m3-filters')?.closest('form');
  if (form) await submit(form);
  else await flush(100);
}
function assertJwt(path, token = 'm3-token') {
  if (!calls.some((call) => call.path === path && call.authorization === `Bearer ${token}`)) throw new Error(`Shared JWT missing from ${path}`);
}

const results = [];
async function check(name, run) {
  try {
    await run();
    results.push([name, true]);
  } catch (error) {
    results.push([name, false, String(error.message).slice(0, 950)]);
  }
}

window.__runM3 = async () => {
  await check('checkout deep links stay behind M1 authentication for guests', async () => {
    await mount(checkoutPath(), { guest: true });
    await waitFor(() => text().includes('Sign in to your account'), 'sign-in');
    if (checkout() || calls.some((call) => call.path.startsWith('/api/events'))) throw new Error('Guest accessed attendee checkout');
    if (!document.querySelector('img[alt="Tickets OK"]')) throw new Error('Original logo missing');
  });

  await check('an organizer token cannot enter the attendee routes', async () => {
    await mount(checkoutPath(), { user: { ...attendee, role: 'organizer' } });
    await waitFor(() => text().includes('Sign in to your account'), 'role protection');
    if (sessionStorage.getItem(tokenKey) || checkout() || calls.some((call) => call.path === '/api/bookings')) throw new Error('Wrong-role token bypassed M1 protection');
  });

  await check('the attendee root opens discovery with the existing booking navigation', async () => {
    await mount('/');
    await waitFor(() => text().includes('Cairo Jazz Night') && text().includes('Technology Meetup'), 'discovery');
    if (!byText('nav a', 'My Bookings') || !document.querySelector('nav a[href="/events"]')) throw new Error('Attendee navigation missing');
    if (window.location.hash) throw new Error('Discovery is using hash routing');
  });

  await check('search, category and date filters use combined backend query parameters', async () => {
    await mount('/events');
    await waitFor(() => text().includes('Technology Meetup'), 'initial events');
    await typeInto(document.getElementById('m3-search'), ' jazz ');
    await typeInto(document.getElementById('m3-category'), 'Music');
    await typeInto(document.getElementById('m3-date'), future.slice(0, 10));
    await applyFilters();
    await waitFor(() => calls.some((call) => call.path === '/api/events' && call.url.searchParams.get('search') === 'jazz'
      && call.url.searchParams.get('category') === 'Music' && call.url.searchParams.get('date') === future.slice(0, 10)), 'combined query');
    await waitFor(() => !text().includes('Technology Meetup') && text().includes('Cairo Jazz Night'), 'filtered events');
  });

  await check('an empty discovery result shows an empty state', async () => {
    await mount('/events');
    await waitFor(() => document.getElementById('m3-search'), 'search');
    await typeInto(document.getElementById('m3-search'), 'No matching event');
    await applyFilters();
    await waitFor(() => text().includes('No events found'), 'empty search');
    if (document.querySelector('.m3-event-card')) throw new Error('Stale event cards remained after empty search');
  });

  await check('discovery API failures remain visible', async () => {
    await mount('/events', { prepare: () => { state.listError = failure(503, 'UNAVAILABLE', 'Discovery is temporarily unavailable.'); } });
    await waitFor(() => text().includes('Discovery is temporarily unavailable.'), 'discovery failure');
    if (document.querySelector('.m3-event-card')) throw new Error('Discovery failure rendered invented events');
  });

  await check('discovery details use React Router and show EGP tickets with existing M5 feedback', async () => {
    await mount('/events');
    await waitFor(() => document.querySelector('.m3-event-card'), 'event card');
    await click(byText('.m3-event-card a, .m3-event-card button', 'View details'));
    await waitFor(() => window.location.pathname === `/events/${eventId}` && document.querySelector('.fb-root'), 'event details');
    if (!text().includes('250.00 EGP') || !text().includes('Excellent jazz performances.')) throw new Error('Ticket price or M5 feedback missing');
    if (!document.querySelector(`a[href="${checkoutPath()}"]`)) throw new Error('Ticket selection route missing');
    assertJwt(`/api/events/${eventId}/ratings`);
    assertJwt(`/api/events/${eventId}/comments`);
  });

  await check('M3 event details pass the actual organizer to the existing M5 report component', async () => {
    await mount(`/events/${eventId}`);
    await waitFor(() => byText('button', 'Report organizer'), 'organizer report');
    await click(byText('button', 'Report organizer'));
    await click(document.querySelector('input[value="misrepresented_event"]'));
    await typeInto(document.querySelector('.fb-flag textarea'), 'The venue did not match the advertised event.');
    await submit(document.querySelector('.fb-flag form'));
    await waitFor(() => posts('/api/flags').length === 1, 'organizer report request');
    const body = posts('/api/flags')[0].body;
    if (body.eventId !== eventId || body.reportedUserId !== organizerId || body.direction !== 'attendee_to_organizer' || 'bookingId' in body) throw new Error(`Incorrect event feedback references: ${JSON.stringify(body)}`);
    assertJwt('/api/flags');
  });

  await check('M5 receives only booking references matching the displayed event and signed-in attendee', async () => {
    const cases = [
      { booking: { id: bookingId, eventId, attendeeId }, expected: bookingId },
      { booking: { id: bookingId, eventId: secondEventId, attendeeId }, expected: undefined },
      { booking: { id: bookingId, eventId, attendeeId: 'another-attendee' }, expected: undefined },
    ];
    for (const item of cases) {
      await mount(`/events/${eventId}`, { routeState: { booking: item.booking } });
      await waitFor(() => byText('button', 'Report organizer'), 'booking-linked report');
      await click(byText('button', 'Report organizer'));
      await click(document.querySelector('input[value="misrepresented_event"]'));
      await typeInto(document.querySelector('.fb-flag textarea'), 'The event differed from the booking description.');
      await submit(document.querySelector('.fb-flag form'));
      await waitFor(() => posts('/api/flags').length === 1, 'booking-linked report request');
      const body = posts('/api/flags')[0].body;
      if (body.bookingId !== item.expected || body.eventId !== eventId || body.reportedUserId !== organizerId) throw new Error(`M5 received an unrelated booking: ${JSON.stringify(body)}`);
    }
  });

  await check('the M5 summary uses the current M3 event only when requested', async () => {
    await mount(`/events/${eventId}`);
    await waitFor(() => byText('button', 'Summarize comments'), 'summary control');
    if (calls.some((call) => call.path.endsWith('/summary'))) throw new Error('Summary requested before user action');
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Attendees enjoyed the jazz performances.'), 'event summary');
    assertJwt(`/api/events/${eventId}/comments/summary`);
  });

  await check('the existing My Bookings navigation opens the M4 booking list', async () => {
    await mount('/events');
    await waitFor(() => byText('nav a', 'My Bookings'), 'booking navigation');
    await click(byText('nav a', 'My Bookings'));
    await waitFor(() => window.location.pathname === '/bookings' && document.querySelector('.booking-list') && text().includes('Cairo Jazz Night'), 'booking list');
    if (document.querySelector('.m3-page')) throw new Error('Discovery replaced the booking list');
    assertJwt('/api/bookings/my');
  });

  await check('the M4 booking details view supports direct deep links', async () => {
    await mount(`/bookings/${bookingId}`);
    await waitFor(() => document.querySelector('.detail-grid') && text().includes(bookingId), 'booking details');
    if (window.location.pathname !== `/bookings/${bookingId}` || calls.some((call) => call.path === '/api/events')) throw new Error('Booking details route was redirected into discovery');
  });

  await check('checkout selects available tickets, displays piaster prices and disables sold-out types', async () => {
    await mount(checkoutPath());
    await loadedCheckout();
    const general = document.querySelector(`input[name="ticketType"][value="${ticketTypeId}"]`);
    const vip = document.querySelector(`input[name="ticketType"][value="${soldOutId}"]`);
    if (!general?.checked || general.disabled || !vip?.disabled || !text().includes('250.00 EGP') || !text().includes('28 left')) throw new Error('Stock or ticket prices were mapped incorrectly');
    if (!document.querySelector('.m3-checkout button[type="submit"]').disabled) throw new Error('Checkout can submit without simulated acceptance');
  });

  await check('checkout quantity follows the backend twenty-ticket maximum', async () => {
    await mount(checkoutPath());
    await loadedCheckout();
    const plus = document.querySelector('button[aria-label="Increase General"]');
    for (let index = 0; index < 25; index += 1) await click(plus);
    if (document.querySelector('.m3-qty-value')?.textContent !== '20' || !plus.disabled || !text().includes('5,000.00 EGP') && !text().includes('5000.00 EGP')) throw new Error('Checkout did not enforce the backend maximum or piaster total');
  });

  await check('accepted checkout sends the authenticated backend payload and navigates from a flat booking response', async () => {
    await mount(checkoutPath(), { remember: true });
    await acceptCheckout();
    await click(document.querySelector('button[aria-label="Increase General"]'));
    await submit(checkout());
    await waitFor(() => window.location.pathname === `/bookings/${bookingId}`, 'created booking route');
    const post = posts('/api/bookings');
    const expected = { eventId, ticketTypeId, quantity: 2, simulatedCheckoutAccepted: true };
    if (post.length !== 1 || JSON.stringify(post[0].body) !== JSON.stringify(expected)) throw new Error(`Incorrect booking payload: ${JSON.stringify(post)}`);
    assertJwt('/api/bookings');
    await waitFor(() => document.querySelector('.detail-grid') && text().includes(bookingId), 'created booking details');
    if (window.location.hash) throw new Error('Created booking did not use the preserved React Router destination');
    if (localStorage.getItem(tokenKey) !== 'm3-token') throw new Error('Checkout changed remembered authentication');
  });

  await check('free ticket selection uses zero piasters and caps quantity at remaining stock', async () => {
    await mount(checkoutPath(secondEventId));
    await loadedCheckout();
    const plus = document.querySelector('button[aria-label="Increase Free admission"]');
    await click(plus);
    await click(plus);
    if (document.querySelector('.m3-qty-value')?.textContent !== '2' || !plus.disabled || !text().includes('0.00 EGP')) throw new Error('Free ticket stock or price incorrect');
    await click(acceptance());
    await submit(checkout());
    await waitFor(() => posts('/api/bookings').length === 1, 'free booking');
    const body = posts('/api/bookings')[0].body;
    if (body.eventId !== secondEventId || body.ticketTypeId !== freeTypeId || body.quantity !== 2 || 'pricePiasters' in body || 'totalPiasters' in body) throw new Error('Free checkout sent invented prices or incorrect stock');
  });

  await check('cancelled event details and direct checkout do not offer an eligible booking', async () => {
    const prepare = () => { state.events.push(makeEvent({ id: cancelledEventId, status: 'cancelled', cancelledAt: future })); };
    await mount(`/events/${cancelledEventId}`, { prepare });
    await waitFor(() => text().includes('Cairo Jazz Night') && document.querySelector('.fb-root'), 'cancelled details');
    if (document.querySelector(`a[href="${checkoutPath(cancelledEventId)}"]`)) throw new Error('Cancelled event details offer checkout');
    await go(checkoutPath(cancelledEventId));
    await waitFor(() => text().toLowerCase().includes('cancelled'), 'cancelled checkout');
    if (acceptance()) await click(acceptance());
    if (checkout()) await submit(checkout());
    if (posts('/api/bookings').length) throw new Error('Cancelled event sent a booking');
  });

  await check('ticket types with missing stock or price stay unavailable', async () => {
    await mount(checkoutPath(), { prepare: () => {
      state.events[0].ticketTypes = [{ id: 'no-stock', name: 'No stock', pricePiasters: 500 }, { id: 'no-price', name: 'No price', available: 5 }];
    } });
    await loadedCheckout();
    const radios = [...document.querySelectorAll('input[name="ticketType"]')];
    if (radios.some((radio) => !radio.disabled) || !text().includes('Price unavailable')) throw new Error('Missing backend data was treated as purchasable or free');
    await click(acceptance());
    await submit(checkout());
    if (posts('/api/bookings').length) throw new Error('Unavailable ticket type sent a booking');
  });

  await check('an inventory conflict keeps checkout open without a false confirmation', async () => {
    await mount(checkoutPath(), { prepare: () => { state.bookingError = failure(409, 'INSUFFICIENT_INVENTORY', 'Not enough tickets available'); } });
    await acceptCheckout();
    await submit(checkout());
    await waitFor(() => text().includes('Not enough tickets available'), 'inventory rejection');
    if (window.location.pathname !== checkoutPath() || posts('/api/bookings').length !== 1 || document.querySelector('.detail-grid')) throw new Error('Rejected checkout navigated or submitted twice');
    await waitFor(() => acceptance() && !acceptance().checked, 'stock refresh acceptance reset');
  });

  await check('an expired checkout session uses M1 logout and clears both token stores', async () => {
    await mount(checkoutPath(), { remember: true, prepare: () => { state.bookingError = failure(401, 'UNAUTHORIZED', 'Session expired'); } });
    await acceptCheckout();
    await submit(checkout());
    await waitFor(() => text().includes('Sign in to your account'), 'expired checkout session');
    if (localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey) || checkout()) throw new Error('Expired checkout retained protected state');
  });

  await check('M1 login resumes the checkout deep link and supplies its JWT', async () => {
    await mount(checkoutPath(), { guest: true });
    await typeInto(document.getElementById('tk-email'), 'attendee@example.test');
    await typeInto(document.getElementById('tk-password'), 'Attendee-password');
    await submit(document.querySelector('.tk-auth-form'));
    await loadedCheckout();
    await click(acceptance());
    await submit(checkout());
    await waitFor(() => posts('/api/bookings').length === 1, 'signed-in checkout');
    assertJwt('/api/bookings', 'm3-login-token');
  });

  await check('M1 logout removes the active checkout and attendee navigation', async () => {
    await mount(checkoutPath());
    await loadedCheckout();
    await click(byText('button', 'Sign out'));
    await waitFor(() => text().includes('Sign in to your account'), 'sign out');
    if (checkout() || sessionStorage.getItem(tokenKey) || document.querySelector('nav[aria-label="Attendee navigation"]')) throw new Error('Checkout survived logout');
  });

  await check('late event details cannot replace the current route or feedback references', async () => {
    let resolveFirst;
    const first = new Promise((resolve) => { resolveFirst = resolve; });
    await mount(`/events/${eventId}`, { prepare: () => { state.deferred.set(`GET /api/events/${eventId}`, first); } });
    await waitFor(() => calls.some((call) => call.path === `/api/events/${eventId}`), 'first event request');
    await go(`/events/${secondEventId}`);
    await waitFor(() => document.querySelector('.m3-details h1')?.textContent === 'Technology Meetup' && document.querySelector('.fb-root'), 'second event details');
    await act(async () => { resolveFirst(json(200, makeEvent())); });
    await flush();
    if (document.querySelector('.m3-details h1')?.textContent !== 'Technology Meetup' || calls.some((call) => call.path === `/api/events/${eventId}/ratings`)) throw new Error('Late first-event details replaced the current event');
  });

  await check('changing checkout events resets the accepted simulation and quantity', async () => {
    await mount(checkoutPath());
    await acceptCheckout();
    await click(document.querySelector('button[aria-label="Increase General"]'));
    await go(checkoutPath(secondEventId));
    await waitFor(() => text().includes('Free admission') && document.querySelector('.m3-qty-value'), 'second checkout');
    if (acceptance().checked || document.querySelector('.m3-qty-value').textContent !== '1') throw new Error('Checkout carried previous-event acceptance or quantity');
  });

  await check('unknown attendee routes resolve to discovery without replacing booking routes', async () => {
    await mount('/unknown/path');
    await waitFor(() => text().includes('Discover events') && text().includes('Cairo Jazz Night'), 'unknown route fallback');
    if (window.location.pathname !== '/events' && window.location.pathname !== '/') throw new Error('Unknown attendee route did not resolve');
  });

  await act(async () => { root?.unmount(); });
  return results;
};
