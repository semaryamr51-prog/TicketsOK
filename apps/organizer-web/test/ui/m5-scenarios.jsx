import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, ProtectedRoute, useAuth } from '../../../shared/auth.jsx';
import { CommentSummary, CommentsPanel, EventFeedback, FlagOrganizer, RatingsPanel } from '../../../attendee-web/src/features/feedback/index.js';
import EventManage from '../../src/features/events/EventManage.jsx';
import EventBookings from '../../src/features/checkin/EventBookings.jsx';
import FlagAttendee from '../../src/features/flagging/FlagAttendee.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const tokenKey = 'tickets_ok_access_token';
const now = new Date().toISOString();
const oldDate = new Date(Date.now() - 86400000).toISOString();
const ticketCode = 'a'.repeat(48);
const attendee = { id: 'a1', role: 'attendee', fullName: 'Attendee One', email: 'attendee@example.test' };
const organizer = { id: 'o1', role: 'organizer', fullName: 'Organizer One', email: 'organizer@example.test' };
const makeEvent = (overrides = {}) => ({
  id: 'ev1', organizerId: 'o1', title: 'Cairo Feedback Event', description: 'An event with attendee feedback', category: 'Music',
  startsAt: oldDate, venue: 'Cairo Hall', imageUrl: 'https://example.test/event.jpg', status: 'published', cancelledAt: null,
  ticketTypes: [{ id: 'tt1', eventId: 'ev1', name: 'General', pricePiasters: 10000, capacity: 10, soldCount: 1, available: 9 }],
  ...overrides,
});
const makeBooking = (overrides = {}) => ({
  id: 'b1', attendeeId: 'a1', eventId: 'ev1', ticketTypeId: 'tt1', quantity: 1, totalPiasters: 10000, status: 'confirmed',
  attendee, tickets: [{ id: 't1', bookingId: 'b1', ticketCode, status: 'issued', checkedInAt: null }], ...overrides,
});

let state;
const calls = [];
function reset(role) {
  state = {
    user: role === 'organizer' ? organizer : attendee,
    ratings: { ev1: [{ id: 'r1', attendeeId: 'a2', score: 4 }], ev2: [] },
    comments: {
      ev1: [
        { id: 'c1', attendeeId: 'a2', text: 'Older attendee comment', createdAt: oldDate },
        { id: 'c2', attendeeId: 'a3', text: 'Newest attendee comment', createdAt: now },
      ],
      ev2: [{ id: 'c3', attendeeId: 'a4', text: 'Another event comment', createdAt: now }],
    },
    summaries: { ev1: { eventId: 'ev1', commentCount: 2, summary: 'Attendees enjoyed the show.', generatedAt: now } },
    deferred: new Map(),
    events: [makeEvent()],
    bookings: [makeBooking()],
    flags: [],
    ratingError: null,
    commentResponse: null,
    flagError: null,
    summaryError: null,
  };
  calls.length = 0;
}

const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
const failure = (status, code, message) => ({ status, code, message });
const errorResponse = ({ status, code, message }) => json(status, { error: { code, message } });
window.fetch = async (url, options = {}) => {
  const path = String(url).replace('http://localhost:4000', '');
  const method = options.method || 'GET';
  const body = options.body ? JSON.parse(options.body) : undefined;
  calls.push({ path, method, body, authorization: options.headers?.Authorization, signal: options.signal });
  if (path === '/api/auth/me') return json(200, { user: state.user });
  if (method === 'GET' && state.deferred.has(path)) return state.deferred.get(path);
  if (path === '/api/organizer/events') return json(200, { items: state.events });
  if (path === '/api/organizer/events/ev1/bookings') return json(200, { items: state.bookings });
  if (path === '/api/tickets/check-in' && method === 'POST') {
    const ticket = state.bookings.flatMap((booking) => booking.tickets).find((item) => item.ticketCode === body.ticketCode);
    if (!ticket) return errorResponse(failure(404, 'TICKET_NOT_FOUND', 'Ticket not found'));
    ticket.status = 'used';
    ticket.checkedInAt = now;
    return json(200, ticket);
  }
  const ratingsMatch = path.match(/^\/api\/events\/([^/]+)\/ratings$/);
  if (ratingsMatch) {
    const eventId = decodeURIComponent(ratingsMatch[1]);
    if (method === 'GET') return json(200, { items: state.ratings[eventId] || [] });
    if (state.ratingError) return errorResponse(state.ratingError);
    if ((state.ratings[eventId] || []).some((item) => item.attendeeId === state.user.id)) return errorResponse(failure(409, 'ALREADY_RATED', 'Already rated'));
    const rating = { id: 'r-new', eventId, attendeeId: state.user.id, score: body.score };
    state.ratings[eventId] = [...(state.ratings[eventId] || []), rating];
    return json(201, rating);
  }
  const commentsMatch = path.match(/^\/api\/events\/([^/]+)\/comments$/);
  if (commentsMatch) {
    const eventId = decodeURIComponent(commentsMatch[1]);
    if (method === 'GET') return json(200, { items: state.comments[eventId] || [] });
    if (state.commentResponse) return state.commentResponse;
    const comment = { id: 'c-new', eventId, attendeeId: state.user.id, text: body.text, createdAt: new Date(Date.now() + 1000).toISOString() };
    state.comments[eventId] = [...(state.comments[eventId] || []), comment];
    return json(201, comment);
  }
  const summaryMatch = path.match(/^\/api\/events\/([^/]+)\/comments\/summary$/);
  if (summaryMatch) {
    if (state.summaryError) return errorResponse(state.summaryError);
    const eventId = decodeURIComponent(summaryMatch[1]);
    return json(200, state.summaries[eventId] || { eventId, commentCount: 0, summary: null });
  }
  if (path === '/api/flags' && method === 'POST') {
    if (state.flagError) return errorResponse(state.flagError);
    const flag = { id: `flag-${state.flags.length + 1}`, reporterId: state.user.id, ...body };
    state.flags.push(flag);
    return json(201, flag);
  }
  return errorResponse(failure(404, 'NOT_FOUND', `Unexpected request ${method} ${path}`));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = async (ms = 20) => act(async () => { await sleep(ms); });
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const byText = (selector, value) => [...document.querySelectorAll(selector)].find((element) => element.textContent.trim().includes(value));
const postCalls = (path) => calls.filter((call) => call.method === 'POST' && call.path === path);
async function waitFor(check, label) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > 3000) throw new Error(`Timed out waiting for ${label}: ${text().slice(0, 700)}`);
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
}
async function submit(form) {
  if (!form) throw new Error('Expected form was not rendered');
  await act(async () => { form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  await flush();
}
async function postComment(value = 'New feedback') {
  const field = document.querySelector('textarea[id^="fb-comment-text-"]');
  await typeInto(field, value);
  await submit(field.form);
}
function assertSummaryReset() {
  if (!byText('.fb-ai button', 'Summarize comments') || document.querySelector('.fb-ai-result, .fb-ai [role="status"], .fb-ai [role="alert"]')) throw new Error('Stale summary state after posting');
  if (calls.filter((call) => call.path.endsWith('/summary')).length !== 1) throw new Error('Posting triggered another summary request');
}
function Probe() {
  const { status } = useAuth();
  return <output id="m5-session">{status}</output>;
}

let root;
let activeRole;
async function render(screen) {
  await act(async () => {
    root.render(<AuthProvider role={activeRole}><Probe /><ProtectedRoute role={activeRole} fallback={<p>Signed out</p>}>{screen}</ProtectedRoute></AuthProvider>);
  });
  await flush();
}
async function mount(screen, { role = 'attendee', prepare } = {}) {
  if (root) await act(async () => { root.unmount(); });
  reset(role);
  prepare?.();
  activeRole = role;
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(tokenKey, 'm5-token');
  root = createRoot(document.getElementById('root'));
  await render(screen);
  await waitFor(() => document.getElementById('m5-session').textContent === 'authenticated', 'authenticated session');
}
function assertJwt(path) {
  if (!calls.some((call) => call.path === path && call.authorization === 'Bearer m5-token')) throw new Error(`Shared JWT missing from ${path}`);
}

const results = [];
async function check(name, run) {
  try {
    await run();
    results.push([name, true]);
  } catch (error) {
    results.push([name, false, String(error.message).slice(0, 900)]);
  }
}

window.__runM5 = async () => {
  await check('EventFeedback without an event does not request feedback', async () => {
    await mount(<EventFeedback />);
    if (document.querySelector('.fb-root') || calls.some((call) => call.path.startsWith('/api/events/'))) throw new Error('Missing event requested feedback');
  });

  await check('attendee feedback loads current-event ratings and newest comments with the shared JWT', async () => {
    await mount(<EventFeedback eventId="ev1" organizerId="o1" bookingId="b1" />);
    await waitFor(() => text().includes('Newest attendee comment') && text().includes('4.0'), 'feedback data');
    assertJwt('/api/events/ev1/ratings');
    assertJwt('/api/events/ev1/comments');
    const comments = [...document.querySelectorAll('.fb-comment-text')].map((element) => element.textContent);
    if (comments.join('|') !== 'Newest attendee comment|Older attendee comment') throw new Error('Comments are not newest first');
    if (calls.some((call) => call.path.endsWith('/summary'))) throw new Error('AI summary requested before user action');
    if (!byText('button', 'Submit rating') || !byText('button', 'Post comment') || !byText('button', 'Report organizer')) throw new Error('Attendee controls missing');
  });

  await check('rating requires a star selection before posting', async () => {
    await mount(<RatingsPanel eventId="ev1" />);
    await submit(document.querySelector('.fb-form'));
    if (!text().includes('Choose a rating from 1 to 5 stars.') || postCalls('/api/events/ev1/ratings').length) throw new Error('Empty rating was accepted');
  });

  await check('a saved rating reloads totals and prevents duplicate submission', async () => {
    await mount(<RatingsPanel eventId="ev1" />);
    await click(document.querySelector('input[type="radio"][value="5"]'));
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => text().includes('You rated this event 5 out of 5'), 'own rating');
    const post = postCalls('/api/events/ev1/ratings');
    if (post.length !== 1 || JSON.stringify(post[0].body) !== '{"score":5}') throw new Error('Incorrect rating payload');
    assertJwt('/api/events/ev1/ratings');
    if (byText('button', 'Submit rating') || !text().includes('4.5') || !text().includes('2 ratings')) throw new Error('Saved rating was not reflected');
  });

  await check('an existing attendee rating suppresses the rating form', async () => {
    await mount(<RatingsPanel eventId="ev1" />, { prepare: () => { state.ratings.ev1.push({ id: 'own', attendeeId: 'a1', score: 3 }); } });
    await waitFor(() => text().includes('You rated this event 3 out of 5'), 'existing rating');
    if (byText('button', 'Submit rating')) throw new Error('Existing attendee rating can be submitted twice');
  });

  await check('rating conflicts show the backend rejection and refresh the ratings', async () => {
    await mount(<RatingsPanel eventId="ev1" />, { prepare: () => { state.ratingError = failure(409, 'ALREADY_RATED', 'Already rated'); } });
    await click(document.querySelector('input[type="radio"][value="4"]'));
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => text().includes('You have already rated this event.'), 'rating conflict');
    if (calls.filter((call) => call.method === 'GET' && call.path === '/api/events/ev1/ratings').length < 2) throw new Error('Rating conflict did not refresh the list');
  });

  await check('empty comments are validated before posting', async () => {
    await mount(<CommentsPanel eventId="ev1" />);
    await typeInto(document.querySelector('textarea'), '   ');
    await submit(document.querySelector('.fb-form'));
    if (!text().includes('Write a comment before posting.') || postCalls('/api/events/ev1/comments').length) throw new Error('Empty comment was submitted');
  });

  await check('comments post trimmed text with the JWT and render text safely', async () => {
    await mount(<CommentsPanel eventId="ev1" />);
    await typeInto(document.querySelector('textarea'), '  <strong>Amazing show</strong>  ');
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => text().includes('Your comment was posted.'), 'comment save');
    const post = postCalls('/api/events/ev1/comments')[0];
    if (post?.body.text !== '<strong>Amazing show</strong>') throw new Error('Comment text was not trimmed');
    assertJwt('/api/events/ev1/comments');
    const first = document.querySelector('.fb-comment-text');
    if (first.textContent !== '<strong>Amazing show</strong>' || first.querySelector('strong')) throw new Error('Comment was not safely rendered as newest text');
    if (document.querySelector('textarea').value) throw new Error('Posted comment was not cleared');
  });

  await check('AI summary is requested on demand for this event and includes its comment count', async () => {
    await mount(<CommentSummary eventId="ev1" />);
    if (calls.some((call) => call.path.endsWith('/summary'))) throw new Error('Summary was requested automatically');
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Attendees enjoyed the show.'), 'summary result');
    assertJwt('/api/events/ev1/comments/summary');
    if (!text().includes('Based on 2 comments')) throw new Error('Summary count missing');
  });

  await check('an empty event summary does not fabricate feedback', async () => {
    await mount(<CommentSummary eventId="ev2" />);
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('There are no comments for this event yet'), 'empty summary');
    if (document.querySelector('.fb-ai-result')) throw new Error('Empty event showed an AI result');
  });

  await check('posting the first comment clears the empty summary without requesting another', async () => {
    await mount(<EventFeedback eventId="ev2" />, { prepare: () => { state.comments.ev2 = []; } });
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('There are no comments for this event yet'), 'empty summary');
    await postComment();
    if (!byText('.fb-comment-text', 'New feedback')) throw new Error('First comment was not shown');
    assertSummaryReset();
  });

  await check('a saved comment clears a generated summary until explicit refresh', async () => {
    await mount(<EventFeedback eventId="ev1" />);
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Based on 2 comments'), 'original summary');
    await postComment();
    assertSummaryReset();
    state.summaries.ev1 = { eventId: 'ev1', commentCount: 3, summary: 'Updated summary' };
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Updated summary') && text().includes('Based on 3 comments'), 'refreshed summary');
  });

  await check('invalid and rejected comments preserve the current summary', async () => {
    await mount(<EventFeedback eventId="ev1" />);
    await click(byText('button', 'Summarize comments'));
    await postComment('   ');
    if (!text().includes('Write a comment') || !text().includes('Based on 2 comments')) throw new Error('Invalid comment cleared the summary');
    state.commentResponse = errorResponse(failure(400, 'VALIDATION_ERROR', 'Invalid comment'));
    await postComment();
    if (!text().includes('Invalid comment') || !text().includes('Based on 2 comments')) throw new Error('Rejected comment cleared the summary');
  });

  await check('posting cancels a pending summary and ignores the late response', async () => {
    const pending = Promise.withResolvers();
    await mount(<EventFeedback eventId="ev1" />, { prepare: () => { state.deferred.set('/api/events/ev1/comments/summary', pending.promise); } });
    await click(byText('button', 'Summarize comments'));
    const request = calls.find((call) => call.path.endsWith('/summary'));
    if (!byText('button', 'Summarizing')?.disabled) throw new Error('Summary was not pending');
    await postComment();
    await act(async () => { pending.resolve(json(200, state.summaries.ev1)); });
    if (!request.signal.aborted) throw new Error('Old summary was not cancelled');
    assertSummaryReset();
  });

  await check('a comment saved after switching events leaves the new event summary intact', async () => {
    const pending = Promise.withResolvers();
    await mount(<EventFeedback eventId="ev2" />);
    state.commentResponse = pending.promise;
    await postComment();
    if (!byText('button', 'Posting')?.disabled) throw new Error('Comment was not pending');
    await render(<EventFeedback eventId="ev1" />);
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Based on 2 comments'), 'second event summary');
    await act(async () => { pending.resolve(json(201, { id: 'saved', eventId: 'ev2', text: 'New feedback' })); });
    if (!text().includes('Based on 2 comments')) throw new Error('Previous event cleared the current summary');
  });

  await check('unconfigured AI errors can be retried successfully after posting', async () => {
    await mount(<EventFeedback eventId="ev1" />);
    await postComment();
    state.summaryError = failure(503, 'SUMMARY_UNAVAILABLE', 'Not configured');
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('The comment summary service is not available right now.'), 'unconfigured AI');
    state.summaryError = null;
    state.summaries.ev1.commentCount = 3;
    await click(byText('button', 'Try again'));
    await waitFor(() => text().includes('Attendees enjoyed the show.') && text().includes('Based on 3 comments'), 'AI retry');
  });

  await check('AI provider and rate limit failures have actionable messages', async () => {
    await mount(<CommentSummary eventId="ev1" />, { prepare: () => { state.summaryError = failure(502, 'SUMMARY_PROVIDER_ERROR', 'Unavailable'); } });
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('The AI service did not respond.'), 'provider error');
    state.summaryError = failure(429, 'RATE_LIMITED', 'Slow down');
    await click(byText('button', 'Try again'));
    await waitFor(() => text().includes('Wait a minute and try again.'), 'AI rate limit');
  });

  await check('a summary labeled for another event is never rendered', async () => {
    await mount(<CommentSummary eventId="ev1" />, { prepare: () => { state.summaries.ev1 = { eventId: 'ev2', commentCount: 1, summary: 'Wrong-event summary' }; } });
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => document.querySelector('[role="alert"]'), 'summary event rejection');
    if (text().includes('Wrong-event summary')) throw new Error('Cross-event AI summary was rendered');
  });

  await check('organizer reports validate reason and explanation before posting', async () => {
    await mount(<FlagOrganizer eventId="ev1" organizerId="o1" bookingId="b1" />);
    await click(byText('button', 'Report organizer'));
    if (postCalls('/api/flags').length) throw new Error('Opening the report submitted it');
    await submit(document.querySelector('.fb-form'));
    if (!text().includes('Choose a reason for your report.') || !text().includes('Explain what happened.') || postCalls('/api/flags').length) throw new Error('Incomplete organizer report was submitted');
  });

  await check('organizer reports use the existing flag API with event and booking references', async () => {
    await mount(<FlagOrganizer eventId="ev1" organizerId="o1" bookingId="b1" />);
    await click(byText('button', 'Report organizer'));
    await click(document.querySelector('input[value="misrepresented_event"]'));
    await typeInto(document.querySelector('textarea'), '  The advertised venue was different.  ');
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => text().includes('Your report was submitted.'), 'organizer report saved');
    const post = postCalls('/api/flags')[0];
    const expected = { reportedUserId: 'o1', eventId: 'ev1', direction: 'attendee_to_organizer', reason: 'misrepresented_event', details: 'The advertised venue was different.', bookingId: 'b1' };
    if (JSON.stringify(post?.body) !== JSON.stringify(expected)) throw new Error(`Incorrect report payload: ${JSON.stringify(post?.body)}`);
    assertJwt('/api/flags');
    if (byText('button', 'Submit report')) throw new Error('Submitted report form remained active');
  });

  await check('report failures retain the explanation for retry', async () => {
    await mount(<FlagOrganizer eventId="ev1" organizerId="o1" />, { prepare: () => { state.flagError = failure(403, 'FORBIDDEN', 'Not permitted'); } });
    await click(byText('button', 'Report organizer'));
    await click(document.querySelector('input[value="cancelled_without_notice"]'));
    await typeInto(document.querySelector('textarea'), 'No cancellation notice was sent.');
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => text().includes('Your account is not allowed to send this report.'), 'report rejection');
    if (document.querySelector('textarea').value !== 'No cancellation notice was sent.') throw new Error('Rejected report lost its explanation');
  });

  await check('organizer EventManage shows read-only feedback while preserving M2 ticket management', async () => {
    await mount(<EventManage eventId="ev1" />, { role: 'organizer' });
    await waitFor(() => text().includes('Newest attendee comment') && text().includes('Ratings') && text().includes('General'), 'organizer feedback integration');
    assertJwt('/api/events/ev1/ratings');
    assertJwt('/api/events/ev1/comments');
    if (!byText('button', 'Add ticket type') || !byText('a', 'Bookings and check-in')) throw new Error('M2 event management controls were removed');
    if (byText('button', 'Submit rating') || byText('button', 'Post comment') || byText('button', 'Summarize comments') || byText('button', 'Report organizer')) throw new Error('Organizer saw attendee-only controls');
  });

  await check('attendees do not see organizer no-show controls', async () => {
    await mount(<FlagAttendee eventId="ev1" bookingId="b1" attendeeId="a1" />);
    if (byText('button', 'Flag as no-show')) throw new Error('Attendee can flag no-shows');
  });

  await check('M2 attendee lists offer no-show confirmation without removing manual check-in', async () => {
    await mount(<EventBookings eventId="ev1" />, { role: 'organizer' });
    await waitFor(() => byText('button', 'Flag as no-show') && byText('button', 'Mark as Used'), 'integrated attendee controls');
    await click(byText('button', 'Flag as no-show'));
    if (postCalls('/api/flags').length) throw new Error('No-show submitted before confirmation');
    await typeInto(document.querySelector('.fa-textarea'), '  Did not arrive.  ');
    await submit(document.querySelector('.fa-box'));
    await waitFor(() => text().includes('was flagged as a no-show'), 'no-show saved');
    const expected = { reportedUserId: 'a1', eventId: 'ev1', direction: 'organizer_to_attendee', reason: 'no_show', bookingId: 'b1', details: 'Did not arrive.' };
    if (JSON.stringify(postCalls('/api/flags')[0]?.body) !== JSON.stringify(expected)) throw new Error('Incorrect no-show payload');
    assertJwt('/api/flags');
    if (!byText('button', 'Mark as Used')) throw new Error('No-show action removed manual check-in');
  });

  await check('no-show backend eligibility errors remain visible without reporting success', async () => {
    await mount(<FlagAttendee eventId="ev1" bookingId="b1" attendeeId="a1" attendeeName="Attendee One" />, {
      role: 'organizer', prepare: () => { state.flagError = failure(409, 'NO_SHOW_NOT_ELIGIBLE', 'Attendee has a checked-in ticket'); },
    });
    await click(byText('button', 'Flag as no-show'));
    await submit(document.querySelector('form'));
    await waitFor(() => text().includes('this attendee checked in with a ticket'), 'no-show eligibility rejection');
    if (text().includes('was flagged as a no-show')) throw new Error('Rejected no-show showed success');
  });

  await check('a feedback API 401 uses M1 logout and clears the stored session', async () => {
    await mount(<FlagOrganizer eventId="ev1" organizerId="o1" />, { prepare: () => { state.flagError = failure(401, 'UNAUTHORIZED', 'Expired'); } });
    await click(byText('button', 'Report organizer'));
    await click(document.querySelector('input[value="misrepresented_event"]'));
    await typeInto(document.querySelector('textarea'), 'The event was misrepresented.');
    await submit(document.querySelector('.fb-form'));
    await waitFor(() => document.getElementById('m5-session').textContent === 'guest', 'expired feedback session');
    if (sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey) || document.querySelector('.fb-flag')) throw new Error('Feedback bypassed M1 logout');
  });

  await check('changing EventFeedback events resets attendee controls and old feedback', async () => {
    await mount(<EventFeedback eventId="ev1" organizerId="o1" />, { prepare: () => { state.ratings.ev1.push({ id: 'own', attendeeId: 'a1', score: 5 }); } });
    await waitFor(() => text().includes('You rated this event 5 out of 5'), 'first-event own rating');
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('Attendees enjoyed the show.'), 'first summary');
    await render(<EventFeedback eventId="ev2" organizerId="o2" />);
    await waitFor(() => text().includes('Another event comment') && byText('button', 'Submit rating'), 'second-event controls');
    if (text().includes('Newest attendee comment') || text().includes('You rated this event 5') || text().includes('Attendees enjoyed the show.')) throw new Error('Feedback state leaked between events');
  });

  await check('a late comment response cannot replace the current event list', async () => {
    let resolveFirst;
    const first = new Promise((resolve) => { resolveFirst = resolve; });
    await mount(<CommentsPanel eventId="ev1" />, { prepare: () => { state.deferred.set('/api/events/ev1/comments', first); } });
    await waitFor(() => calls.some((call) => call.path === '/api/events/ev1/comments'), 'first comments request');
    const request = calls.find((call) => call.path === '/api/events/ev1/comments');
    await render(<CommentsPanel eventId="ev2" />);
    await waitFor(() => text().includes('Another event comment'), 'new comments');
    await act(async () => { resolveFirst(json(200, { items: [{ id: 'late', attendeeId: 'a2', text: 'Late old-event comment', createdAt: now }] })); });
    await flush();
    if (!request.signal.aborted || text().includes('Late old-event comment') || !text().includes('Another event comment')) throw new Error('Old comment response replaced new event data');
  });

  await check('changing events aborts an in-flight summary and ignores its late result', async () => {
    let resolveFirst;
    const first = new Promise((resolve) => { resolveFirst = resolve; });
    await mount(<CommentSummary eventId="ev1" />, { prepare: () => { state.deferred.set('/api/events/ev1/comments/summary', first); } });
    await click(byText('button', 'Summarize comments'));
    const request = calls.find((call) => call.path === '/api/events/ev1/comments/summary');
    await render(<CommentSummary eventId="ev2" />);
    await act(async () => { resolveFirst(json(200, { eventId: 'ev1', commentCount: 1, summary: 'Late old-event summary' })); });
    await flush();
    if (!request.signal.aborted || text().includes('Late old-event summary') || document.querySelector('.fb-ai-result')) throw new Error('Old summary leaked into new event');
    await click(byText('button', 'Summarize comments'));
    await waitFor(() => text().includes('There are no comments for this event yet'), 'new event summary');
  });

  await act(async () => { root?.unmount(); });
  return results;
};
