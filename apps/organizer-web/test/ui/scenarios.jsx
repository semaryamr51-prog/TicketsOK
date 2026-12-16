import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../src/App.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const future = new Date(Date.now() + 14 * 86400000).toISOString();
const tokenKey = 'tickets_ok_access_token';
const organizer = { id: 'o1', role: 'organizer', fullName: 'Org One', email: 'org@example.test' };
const makeEvent = (over = {}) => ({
  id: 'ev1', organizerId: 'o1', title: 'Cairo Tech Meetup', description: 'Talks', category: 'Technology', startsAt: future,
  venue: 'Cairo Hall', imageUrl: 'https://example.test/a.jpg', status: 'published', cancelledAt: null,
  ticketTypes: [{ id: 'tt1', eventId: 'ev1', name: 'General', pricePiasters: 25000, capacity: 10, soldCount: 3, available: 7 }],
  ...over,
});

let state;
const calls = [];
const reset = () => {
  state = {
    authUser: organizer,
    sessionStatus: 200,
    eventsStatus: 200,
    events: [makeEvent(), makeEvent({ id: 'ev2', title: 'Old Gig', status: 'cancelled', cancelledAt: future, ticketTypes: [] })],
    tickets: [
      { id: 't1', bookingId: 'b1', ticketCode: 'a'.repeat(48), status: 'issued', checkedInAt: null },
      { id: 't2', bookingId: 'b1', ticketCode: 'b'.repeat(48), status: 'issued', checkedInAt: null },
    ],
    resolve: { ok: true, eventId: 'ev1' },
    checkIn: {},
  };
  calls.length = 0;
};

const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
const err = (status, code, message, details) => json(status, { error: { code, message, ...(details ? { details } : {}) } });

window.fetch = async (url, options = {}) => {
  const path = String(url).replace('http://localhost:4000', '');
  const method = options.method || 'GET';
  const body = options.body ? JSON.parse(options.body) : undefined;
  calls.push({ method, path, body, authorization: options.headers?.Authorization });
  if (path === '/api/auth/me') return state.sessionStatus === 200
    ? json(200, { user: state.authUser })
    : err(state.sessionStatus, 'SESSION_ERROR', 'Could not verify session');
  if (path === '/api/auth/login' && method === 'POST') return json(200, { user: state.authUser, accessToken: 'login-token' });
  if (path === '/api/auth/register' && method === 'POST') return json(201, { user: state.authUser, accessToken: 'register-token' });
  if (path === '/api/organizer/events' && state.eventsStatus !== 200) return err(state.eventsStatus, 'UNAUTHORIZED', 'Session expired');
  if (path === '/api/organizer/events' && method === 'GET') return json(200, { items: state.events });
  if (path === '/api/events' && method === 'POST') {
    const created = makeEvent({ id: 'ev3', ...body, startsAt: body.startsAt, ticketTypes: [] });
    state.events.push(created);
    return json(201, created);
  }
  let m = path.match(/^\/api\/events\/(\w+)\/cancel$/);
  if (m && method === 'PATCH') {
    const ev = state.events.find((e) => e.id === m[1]);
    ev.status = 'cancelled';
    return json(200, ev);
  }
  m = path.match(/^\/api\/events\/(\w+)\/ticket-types$/);
  if (m && method === 'POST') {
    const ev = state.events.find((e) => e.id === m[1]);
    const type = { id: `tt${ev.ticketTypes.length + 9}`, eventId: ev.id, name: body.name, pricePiasters: body.pricePiasters, capacity: body.capacity, soldCount: 0, available: body.capacity };
    ev.ticketTypes.push(type);
    return json(201, type);
  }
  m = path.match(/^\/api\/events\/(\w+)\/ticket-types\/(\w+)$/);
  if (m && method === 'PATCH') return err(409, 'CAPACITY_BELOW_SOLD', 'Capacity cannot be lower than tickets already allocated');
  m = path.match(/^\/api\/events\/(\w+)$/);
  if (m && method === 'PATCH') {
    const ev = state.events.find((e) => e.id === m[1]);
    Object.assign(ev, body);
    return json(200, ev);
  }
  if (path === '/api/organizer/events/ev1/bookings') {
    return json(200, { items: [{ id: 'b1', attendeeId: 'u1', eventId: 'ev1', ticketTypeId: 'tt1', quantity: 2, unitPricePiasters: 25000, totalPiasters: 50000, status: 'confirmed', checkoutMethod: 'simulated', attendee: { id: 'u1', fullName: 'Sara Ahmed', email: 'sara@example.test', role: 'attendee' }, tickets: state.tickets }] });
  }
  if (path === '/api/tickets/check-in' && method === 'POST') {
    if (state.checkInDelay) await state.checkInDelay;
    const forced = state.checkIn[body.ticketCode];
    if (forced) return forced;
    const ticket = state.tickets.find((t) => t.ticketCode === body.ticketCode);
    if (!ticket) return err(404, 'TICKET_NOT_FOUND', 'Ticket not found');
    if (ticket.status !== 'issued') return err(409, 'TICKET_ALREADY_USED', 'Ticket has already been used or is invalid');
    ticket.status = 'used';
    ticket.checkedInAt = new Date().toISOString();
    return json(200, { id: ticket.id, bookingId: ticket.bookingId, ticketCode: ticket.ticketCode, status: 'used', checkedInAt: ticket.checkedInAt });
  }
  if (path === '/api/qr/resolve' && method === 'POST') {
    if (body.payload === 'FORGED') return err(400, 'INVALID_QR', 'QR code is invalid');
    if (body.payload === 'OTHERORG') return err(403, 'FORBIDDEN', 'Ticket does not belong to one of your events');
    const ticket = state.tickets[body.payload === 'TKOK1.second.sig' ? 1 : 0];
    return json(200, { ticketCode: ticket.ticketCode, ticketId: ticket.id, eventId: state.resolve.eventId, ticketStatus: ticket.status, eventStatus: 'published' });
  }
  return err(404, 'NOT_FOUND', `no mock for ${method} ${path}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const flush = async (ms = 30) => act(async () => { await sleep(ms); });
async function waitFor(check, label, timeout = 3000) {
  const start = Date.now();
  for (;;) {
    let value = false;
    try { value = check(); } catch { value = false; }
    if (value) return value;
    if (Date.now() - start > timeout) throw new Error(`timeout: ${label}\nDOM: ${text().slice(0, 600)}`);
    await flush(25);
  }
}
const byText = (selector, needle) => [...document.querySelectorAll(selector)].find((el) => el.textContent.trim().includes(needle));
const click = async (el) => { await act(async () => { el.click(); }); await flush(); };
async function typeInto(el, value) {
  await act(async () => {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new window.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
const go = async (hash) => { window.location.hash = hash; await flush(60); };

const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push([name, true]);
  } catch (error) {
    results.push([name, false, String(error.message).slice(0, 700)]);
  }
};

window.__run = async () => {
  const container = document.getElementById('root');
  let authRoot;
  async function mountAuth({ sessionToken, localToken, user = organizer, sessionStatus = 200, eventsStatus = 200, hash = '#/events' } = {}) {
    if (authRoot) await act(async () => { authRoot.unmount(); });
    reset();
    state.authUser = user;
    state.sessionStatus = sessionStatus;
    state.eventsStatus = eventsStatus;
    sessionStorage.clear();
    localStorage.clear();
    if (sessionToken) sessionStorage.setItem(tokenKey, sessionToken);
    if (localToken) localStorage.setItem(tokenKey, localToken);
    window.location.hash = hash;
    authRoot = createRoot(container);
    await act(async () => { authRoot.render(<App />); });
    await flush();
  }
  async function submitAuth() {
    await act(async () => { document.querySelector('.tk-auth-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
  }
  async function enterLogin() {
    await typeInto(document.getElementById('tk-email'), ' org@example.test ');
    await typeInto(document.getElementById('tk-password'), 'Organizer-password');
  }
  function assertGuest() {
    if (!text().includes('Sign in to your account') || document.querySelector('.org-workspace')) throw new Error('organizer workspace is not protected');
    if (calls.some((call) => call.path.startsWith('/api/organizer/'))) throw new Error('protected API requested by guest');
  }

  await check('guest deep links remain behind the M1 sign-in screen', async () => {
    await mountAuth({ hash: '#/scan' });
    assertGuest();
    if (!document.querySelector('img[alt="Tickets OK"]')) throw new Error('Tickets OK logo missing');
  });

  await check('registration validates confirmation, sends organizer role and uses session storage', async () => {
    await mountAuth();
    await click(document.querySelector('.tk-auth-switch button'));
    await typeInto(document.getElementById('tk-fullName'), ' New Organizer ');
    await typeInto(document.getElementById('tk-email'), ' new@example.test ');
    await typeInto(document.getElementById('tk-password'), 'Registration-password');
    await typeInto(document.getElementById('tk-confirm'), 'Different-password');
    await submitAuth();
    if (!text().includes('Passwords do not match.')) throw new Error('confirmation error missing');
    if (calls.some((call) => call.path === '/api/auth/register')) throw new Error('mismatched passwords submitted');
    await typeInto(document.getElementById('tk-confirm'), 'Registration-password');
    await submitAuth();
    await waitFor(() => text().includes('Cairo Tech Meetup'), 'registered workspace');
    const post = calls.find((call) => call.path === '/api/auth/register');
    if (post.body.role !== 'organizer' || post.body.fullName !== 'New Organizer' || post.body.email !== 'new@example.test') throw new Error('incorrect registration payload');
    if (sessionStorage.getItem(tokenKey) !== 'register-token' || localStorage.getItem(tokenKey)) throw new Error('registration storage mismatch');
    if (!calls.some((call) => call.path === '/api/organizer/events' && call.authorization === 'Bearer register-token')) throw new Error('registration JWT not sent to organizer API');
  });

  await check('Remember Me persists login JWT and restores the organizer session', async () => {
    await mountAuth();
    await enterLogin();
    await click(document.querySelector('.tk-check input'));
    await submitAuth();
    await waitFor(() => text().includes('Cairo Tech Meetup'), 'remembered workspace');
    const post = calls.find((call) => call.path === '/api/auth/login');
    if (post.body.email !== 'org@example.test' || post.body.password !== 'Organizer-password') throw new Error('incorrect login payload');
    if (localStorage.getItem(tokenKey) !== 'login-token' || sessionStorage.getItem(tokenKey)) throw new Error('remembered JWT not persisted');
    await mountAuth({ localToken: 'login-token' });
    await waitFor(() => text().includes('Cairo Tech Meetup'), 'restored workspace');
    for (const path of ['/api/auth/me', '/api/organizer/events']) {
      if (!calls.some((call) => call.path === path && call.authorization === 'Bearer login-token')) throw new Error(`JWT missing from ${path}`);
    }
  });

  await check('login without Remember Me uses session storage and logout clears both stores', async () => {
    await mountAuth();
    await enterLogin();
    await submitAuth();
    await waitFor(() => text().includes('Cairo Tech Meetup'), 'session workspace');
    if (sessionStorage.getItem(tokenKey) !== 'login-token' || localStorage.getItem(tokenKey)) throw new Error('session JWT storage mismatch');
    localStorage.setItem(tokenKey, 'stale-token');
    await click(byText('button', 'Sign out'));
    await waitFor(() => text().includes('Sign in to your account'), 'logout');
    if (sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey)) throw new Error('logout retained a token');
    if (document.querySelector('.org-workspace')) throw new Error('workspace remains visible after logout');
  });

  await check('attendee credentials cannot authenticate into the organizer portal', async () => {
    await mountAuth({ user: { ...organizer, role: 'attendee' } });
    await enterLogin();
    await submitAuth();
    await waitFor(() => text().includes('This account cannot sign in to the organizer portal.'), 'role login rejection');
    assertGuest();
    if (sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey)) throw new Error('wrong-role token was stored');
  });

  await check('restored attendee sessions are cleared before organizer APIs are requested', async () => {
    await mountAuth({ localToken: 'attendee-token', user: { ...organizer, role: 'attendee' } });
    await waitFor(() => text().includes('Sign in to your account'), 'role session rejection');
    assertGuest();
    if (localStorage.getItem(tokenKey)) throw new Error('wrong-role session retained');
  });

  await check('expired sessions are cleared during verification and protected API requests', async () => {
    await mountAuth({ sessionToken: 'expired-token', sessionStatus: 401 });
    await waitFor(() => text().includes('Sign in to your account'), 'expired verification');
    assertGuest();
    if (sessionStorage.getItem(tokenKey)) throw new Error('expired session retained');
    await mountAuth({ localToken: 'expired-token', eventsStatus: 401 });
    await waitFor(() => text().includes('Sign in to your account'), 'expired API logout');
    if (localStorage.getItem(tokenKey) || document.querySelector('.org-workspace')) throw new Error('API 401 did not clear protected session');
    if (!calls.some((call) => call.path === '/api/organizer/events' && call.authorization === 'Bearer expired-token')) throw new Error('protected request did not use JWT');
  });

  await check('session verification outages preserve the JWT and block organizer screens', async () => {
    await mountAuth({ localToken: 'saved-token', sessionStatus: 503 });
    await waitFor(() => text().includes('Unable to verify your session.'), 'session outage');
    if (localStorage.getItem(tokenKey) !== 'saved-token') throw new Error('outage cleared saved JWT');
    if (document.querySelector('.org-workspace') || calls.some((call) => call.path.startsWith('/api/organizer/'))) throw new Error('outage exposed organizer workspace');
  });

  await act(async () => { authRoot?.unmount(); });
  reset();
  localStorage.clear();
  sessionStorage.setItem('tickets_ok_access_token', 'test-token');
  window.location.hash = '#/events';
  const root = createRoot(container);
  await act(async () => { root.render(<App />); });

  await check('signed-in organizer sees the events list', async () => {
    await waitFor(() => text().includes('Cairo Tech Meetup'), 'event A');
    await waitFor(() => text().includes('Old Gig'), 'event B');
    if (!text().includes('Cancelled')) throw new Error('cancelled badge missing');
    if (!text().includes('3 / 10 allocated')) throw new Error('allocation summary missing: ' + text().slice(0, 400));
    const cards = [...document.querySelectorAll('.org-event-card')];
    const gig = cards.find((c) => c.textContent.includes('Old Gig'));
    if (gig.textContent.includes('Edit')) throw new Error('cancelled event must not offer Edit');
  });

  await check('create form blocks an empty submit and shows field errors', async () => {
    await go('#/events/new');
    await waitFor(() => document.getElementById('org-ev-title'), 'form');
    const before = calls.filter((c) => c.method === 'POST' && c.path === '/api/events').length;
    await act(async () => { document.querySelector('form.org-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    if (!text().includes('Title is required.')) throw new Error('no title error');
    if (!text().includes('Choose a date and time.')) throw new Error('no date error');
    if (calls.filter((c) => c.method === 'POST' && c.path === '/api/events').length !== before) throw new Error('request was sent');
  });

  await check('create event sends an ISO date with Z and opens the new event', async () => {
    await typeInto(document.getElementById('org-ev-title'), 'New Gig');
    await typeInto(document.getElementById('org-ev-description'), 'Great night');
    await typeInto(document.getElementById('org-ev-category'), 'Music');
    await typeInto(document.getElementById('org-ev-startsLocal'), '2030-05-01T20:30');
    await typeInto(document.getElementById('org-ev-venue'), 'Opera House');
    await typeInto(document.getElementById('org-ev-imageUrl'), 'https://example.test/x.png');
    await act(async () => { document.querySelector('form.org-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
    await waitFor(() => window.location.hash === '#/events/ev3', 'navigate to new event');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/api/events');
    if (!/^2030-05-01T\d{2}:\d{2}:00\.000Z$/.test(post.body.startsAt)) throw new Error('bad date ' + post.body.startsAt);
    if (post.body.title !== 'New Gig' || post.body.venue !== 'Opera House') throw new Error('bad body');
    await waitFor(() => text().includes('New Gig'), 'manage page for new event');
  });

  await check('editing an event sends only changed fields with the organizer JWT', async () => {
    await go('#/events/ev3/edit');
    await waitFor(() => document.getElementById('org-ev-title')?.value === 'New Gig', 'edit form');
    await typeInto(document.getElementById('org-ev-title'), 'Updated Gig');
    await act(async () => { document.querySelector('form.org-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
    await waitFor(() => window.location.hash === '#/events/ev3' && text().includes('Updated Gig'), 'updated event');
    const patch = calls.find((call) => call.method === 'PATCH' && call.path === '/api/events/ev3');
    if (patch?.body.title !== 'Updated Gig' || Object.keys(patch.body).length !== 1) throw new Error('unchanged event fields submitted');
    if (patch.authorization !== 'Bearer test-token') throw new Error('event edit JWT missing');
  });

  await check('ticket type form validates price and capacity before sending', async () => {
    await go('#/events/ev1');
    await waitFor(() => text().includes('Ticket types') && text().includes('General'), 'types');
    await click(byText('button', 'Add ticket type'));
    await typeInto(document.getElementById('org-tt-new-name'), 'VIP');
    await typeInto(document.getElementById('org-tt-new-price'), '-5');
    await typeInto(document.getElementById('org-tt-new-capacity'), '2.5');
    const before = calls.filter((c) => c.path.endsWith('/ticket-types')).length;
    await click(byText('button', 'Add'));
    if (!text().includes('Enter a price such as')) throw new Error('price error missing');
    if (!text().includes('Capacity must be a whole number')) throw new Error('capacity error missing');
    if (calls.filter((c) => c.path.endsWith('/ticket-types')).length !== before) throw new Error('request was sent');
  });

  await check('valid ticket type is created with price in piasters', async () => {
    await typeInto(document.getElementById('org-tt-new-price'), '99.50');
    await typeInto(document.getElementById('org-tt-new-capacity'), '40');
    await click(byText('button', 'Add'));
    await waitFor(() => text().includes('VIP'), 'VIP row');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/api/events/ev1/ticket-types');
    if (post.body.pricePiasters !== 9950 || post.body.capacity !== 40 || post.body.name !== 'VIP') throw new Error(JSON.stringify(post.body));
  });

  await check('capacity below allocated is stopped in the browser', async () => {
    const edit = [...document.querySelectorAll('.org-type')].find((el) => el.textContent.includes('General'));
    await click(edit.querySelector('button'));
    const input = [...document.querySelectorAll('input')].find((el) => el.id.endsWith('-capacity'));
    await typeInto(input, '2');
    const before = calls.filter((c) => c.method === 'PATCH' && c.path.includes('/ticket-types/')).length;
    await click(byText('button', 'Save'));
    if (!text().includes('3 tickets already allocated')) throw new Error('missing message');
    if (calls.filter((c) => c.method === 'PATCH' && c.path.includes('/ticket-types/')).length !== before) throw new Error('request sent');
  });

  await check('server rejection when lowering capacity is shown to the organizer', async () => {
    const input = [...document.querySelectorAll('input')].find((el) => el.id.endsWith('-capacity'));
    await typeInto(input, '5');
    await typeInto([...document.querySelectorAll('input')].find((el) => el.id.endsWith('-name')), 'General 2');
    const type = [...document.querySelectorAll('input')].find((el) => el.id.endsWith('-capacity'));
    await typeInto(type, '3');
    await click(byText('button', 'Save'));
    await waitFor(() => text().includes('Capacity cannot be lower than tickets already allocated'), 'server error');
  });

  await check('cancel event asks for confirmation, then cancels once', async () => {
    await go('#/events/ev1');
    await waitFor(() => byText('button', 'Cancel event'), 'cancel button');
    await click(byText('button', 'Cancel event'));
    if (!document.querySelector('[role=dialog]')) throw new Error('no dialog');
    if (calls.some((c) => c.path === '/api/events/ev1/cancel')) throw new Error('cancelled before confirm');
    await click(document.querySelector('[role=dialog] .org-btn-danger'));
    await waitFor(() => text().includes('This event is cancelled'), 'cancelled banner');
    if (calls.filter((c) => c.path === '/api/events/ev1/cancel').length !== 1) throw new Error('not exactly one cancel call');
    if (byText('button', 'Add ticket type')) throw new Error('add type still offered');
    if (document.querySelector('.org-type input')) throw new Error('ticket type edit remains active after cancellation');
  });

  await check('cancelled events retain attendee lists with check-in closed', async () => {
    await go('#/events/ev1/bookings');
    await waitFor(() => text().includes('Sara Ahmed') && text().includes('check-in is closed'), 'cancelled attendee list');
    if (byText('button', 'Mark as Used')) throw new Error('cancelled event offers check-in');
    if (calls.some((call) => call.path === '/api/tickets/check-in')) throw new Error('cancelled attendee list checked in a ticket');
  });

  state.events[0].status = 'published';
  await go('#/events');

  await check('bookings list shows attendee, tickets and Mark as Used buttons', async () => {
    await go('#/events/ev1/bookings');
    await waitFor(() => text().includes('Sara Ahmed'), 'attendee');
    if (!text().includes('0 of 2 used')) throw new Error('summary missing');
    const buttons = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Mark as Used');
    if (buttons.length !== 2) throw new Error('expected 2 buttons, got ' + buttons.length);
  });

  await check('attendee search matches names, emails and ticket codes', async () => {
    for (const query of ['Sara', 'sara@example.test', 'a'.repeat(48)]) {
      await typeInto(document.getElementById('org-search'), query);
      if (document.querySelectorAll('.org-booking').length !== 1) throw new Error(`attendee missing for ${query}`);
    }
    await typeInto(document.getElementById('org-search'), 'No matching attendee');
    if (!text().includes('Nothing matches your search') || document.querySelector('.org-booking')) throw new Error('unmatched attendee still shown');
    await typeInto(document.getElementById('org-search'), '');
    if (!document.querySelector('.org-booking')) throw new Error('cleared search did not restore attendees');
  });

  await check('Mark as Used checks in exactly one ticket', async () => {
    const buttons = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Mark as Used');
    await click(buttons[0]);
    await waitFor(() => text().includes('Checked in. This ticket is now marked as used.'), 'success message');
    const posts = calls.filter((c) => c.path === '/api/tickets/check-in');
    if (posts.length !== 1 || posts[0].body.ticketCode !== 'a'.repeat(48)) throw new Error('wrong call ' + JSON.stringify(posts));
    const remaining = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Mark as Used');
    if (remaining.length !== 1) throw new Error('used ticket still has a button');
    if (!text().includes('1 of 2 used')) throw new Error('count not updated');
  });

  await check('an already used ticket shows a clear warning', async () => {
    state.tickets[1].status = 'used';
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Mark as Used');
    await click(button);
    await waitFor(() => text().includes('Already used.'), 'already used message');
  });

  await check('scanner: no camera API falls back to a clear message', async () => {
    await go('#/scan');
    await waitFor(() => byText('button', 'Start camera'), 'start button');
    await click(byText('button', 'Start camera'));
    await waitFor(() => text().includes('cannot access the camera'), 'unsupported message');
  });

  await check('scanner: valid pasted code resolves, then checks in, then reports success', async () => {
    state.tickets[0].status = 'issued';
    state.tickets[1].status = 'issued';
    const before = calls.length;
    await typeInto(document.getElementById('org-manual-code'), 'TKOK1.valid.sig');
    await click(byText('button', 'Check in'));
    await waitFor(() => text().includes('Checked in') && text().includes('is now marked as used'), 'success');
    if (!byText('.org-viewfinder .org-result-success', 'Check-in Successful!')) throw new Error('success missing from preview');
    const seq = calls.slice(before).map((c) => c.path);
    if (seq[0] !== '/api/qr/resolve' || seq[1] !== '/api/tickets/check-in') throw new Error('wrong order ' + seq.join(','));
  });

  await check('scanner: the same ticket again shows Already used', async () => {
    await typeInto(document.getElementById('org-manual-code'), 'TKOK1.valid.sig');
    await click(byText('button', 'Check in'));
    await waitFor(() => byText('.org-viewfinder .org-result-warning', 'Already Used'), 'warning result');
    if (!text().includes('Already used')) throw new Error('message missing');
  });

  await check('scanner: forged QR is rejected and never reaches check-in', async () => {
    const before = calls.filter((c) => c.path === '/api/tickets/check-in').length;
    await typeInto(document.getElementById('org-manual-code'), 'FORGED');
    await click(byText('button', 'Check in'));
    await waitFor(() => byText('.org-viewfinder .org-result-error', 'Invalid QR'), 'invalid message');
    if (calls.filter((c) => c.path === '/api/tickets/check-in').length !== before) throw new Error('check-in was called');
  });

  await check('scanner: ticket of another organizer is rejected', async () => {
    await typeInto(document.getElementById('org-manual-code'), 'OTHERORG');
    await click(byText('button', 'Check in'));
    await waitFor(() => byText('.org-viewfinder .org-result-error', 'Unauthorized'), 'forbidden message');
  });

  await check('scanner: a response without confirmed use of this ticket never shows success', async () => {
    const ticket = state.tickets[0];
    try {
      for (const result of [{ ...ticket, status: 'issued' }, { ...state.tickets[1], status: 'used' }]) {
        state.checkIn[ticket.ticketCode] = json(200, result);
        await typeInto(document.getElementById('org-manual-code'), 'TKOK1.valid.sig');
        await click(byText('button', 'Check in'));
        if (!byText('.org-viewfinder .org-result-error', 'Check-in unconfirmed') || document.querySelector('.org-result-success')) {
          throw new Error('unconfirmed response accepted');
        }
      }
    } finally {
      delete state.checkIn[ticket.ticketCode];
    }
  });

  await check('scanner: selecting an event rejects tickets of other events without check-in', async () => {
    await waitFor(() => document.querySelectorAll('#org-scan-event option').length > 1, 'event options');
    await typeInto(document.getElementById('org-scan-event'), 'ev1');
    state.resolve.eventId = 'ev9';
    const before = calls.filter((c) => c.path === '/api/tickets/check-in').length;
    await typeInto(document.getElementById('org-manual-code'), 'TKOK1.valid.sig');
    await click(byText('button', 'Check in'));
    await waitFor(() => byText('.org-viewfinder .org-result-error', 'Wrong event'), 'wrong event');
    if (calls.filter((c) => c.path === '/api/tickets/check-in').length !== before) throw new Error('check-in was called');
  });

  await check('scanner: camera waits for confirmation and scans once per presentation', async () => {
    await go('#/events');
    await go('#/scan');
    state.resolve.eventId = 'ev1';
    for (const ticket of state.tickets) ticket.status = 'issued';
    const previousDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    const video = document.querySelector('.org-viewfinder video');
    Object.defineProperties(video, {
      readyState: { value: video.HAVE_ENOUGH_DATA }, videoWidth: { value: 640 }, videoHeight: { value: 480 },
    });
    video.play = async () => {};
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    const valid = 'TKOK1.valid.sig';
    let frame = valid;
    let frames = 0;
    document.querySelector('.org-scanner canvas').getContext = () => ({
      drawImage() {},
      getImageData() {
        frames += 1;
        return { data: frames === 3 ? '' : frame };
      },
    });
    const before = calls.length;
    const count = (path) => calls.slice(before).filter((c) => c.path === path).length;
    const historySize = () => document.querySelectorAll('.org-history li').length;
    const delay = Promise.withResolvers();
    state.checkInDelay = delay.promise;
    try {
      await click(byText('button', 'Start camera'));
      await waitFor(() => count('/api/tickets/check-in') === 1, 'pending server check-in');
      if (!byText('.org-viewfinder [role=status]', 'Checking ticket...') || document.querySelector('.org-result-success') || historySize()) {
        throw new Error('incorrect feedback before confirmation');
      }
      await act(async () => { delay.resolve(); });
      await waitFor(() => document.querySelector('.org-viewfinder .org-result-success svg'), 'success checkmark');
      await flush(2700);
      if (!byText('.org-viewfinder', 'Check-in Successful!')) throw new Error('success disappeared early');
      await flush(600);
      if (document.querySelector('.org-result')) throw new Error('result did not expire');
      await flush(1000);
      if (count('/api/qr/resolve') !== 1 || count('/api/tickets/check-in') !== 1 || historySize() !== 1) {
        throw new Error('stationary QR repeated');
      }
      frame = '';
      const removedAt = frames;
      await waitFor(() => frames >= removedAt + 4, 'empty camera frames');
      frame = valid;
      await waitFor(() => byText('.org-viewfinder', 'Already Used'), 're-presented ticket');
      frame = 'TKOK1.second.sig';
      await waitFor(() => byText('.org-viewfinder', 'Check-in Successful!'), 'different QR without stopping');
      if (state.tickets[1].status !== 'used' || count('/api/qr/resolve') !== 3 || count('/api/tickets/check-in') !== 3 || historySize() !== 3) {
        throw new Error('unexpected calls or history after changing tickets');
      }
    } finally {
      delay.resolve();
      delete state.checkInDelay;
      if (byText('button', 'Stop camera')) await click(byText('button', 'Stop camera'));
      if (previousDevices) Object.defineProperty(navigator, 'mediaDevices', previousDevices);
      else delete navigator.mediaDevices;
    }
  });

  await check('scanner: stopping while permission is pending disposes of the late camera stream', async () => {
    const previousDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    let resolveStream;
    let stopped = 0;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise((resolve) => { resolveStream = resolve; }) } });
    try {
      await click(byText('button', 'Start camera'));
      await click(byText('button', 'Stop camera'));
      await act(async () => { resolveStream({ getTracks: () => [{ stop: () => { stopped += 1; } }] }); });
      await flush();
      if (stopped !== 1) throw new Error('late camera stream was not stopped');
      if (document.querySelector('video').srcObject != null || !byText('button', 'Start camera')) throw new Error('stopped camera restarted');
    } finally {
      if (previousDevices) Object.defineProperty(navigator, 'mediaDevices', previousDevices);
      else delete navigator.mediaDevices;
    }
  });

  await check('scanner: leaving while permission is pending disposes of the late stream', async () => {
    const previousDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    let resolveStream;
    let stopped = 0;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise((resolve) => { resolveStream = resolve; }) } });
    try {
      await click(byText('button', 'Start camera'));
      await go('#/events');
      await act(async () => { resolveStream({ getTracks: () => [{ stop: () => { stopped += 1; } }] }); });
      await flush();
      if (stopped !== 1) throw new Error('unmounted scanner retained its camera stream');
      if (document.querySelector('video')) throw new Error('scanner remained mounted');
    } finally {
      if (previousDevices) Object.defineProperty(navigator, 'mediaDevices', previousDevices);
      else delete navigator.mediaDevices;
    }
  });

  await check('unknown route shows a not found message', async () => {
    await go('#/nope/1/2/3');
    await waitFor(() => text().includes('This page does not exist'), 'not found');
  });

  await act(async () => { root.unmount(); });

  return results;
};
