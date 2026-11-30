import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRatingInput, validateCommentInput, validateFlagInput, noShowAllowedFrom, isObjectId } from '../src/modules/feedback-ai/rules.js';
import { buildSummaryMessages, selectCommentsForSummary, createGroqSummarizer } from '../src/modules/feedback-ai/ai-summary.js';
import { getFeedbackConfig } from '../src/modules/feedback-ai/config.js';
import { createRating, listRatings, createComment, listComments, createFlag, summarizeComments } from '../src/modules/feedback-ai/service.js';

const ORGANIZER = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const OTHER_ORGANIZER = 'aaaaaaaaaaaaaaaaaaaaaaa2';
const ATTENDEE = 'bbbbbbbbbbbbbbbbbbbbbbb1';
const OTHER_ATTENDEE = 'bbbbbbbbbbbbbbbbbbbbbbb2';
const EVENT = 'ccccccccccccccccccccccc1';
const OTHER_EVENT = 'ccccccccccccccccccccccc2';
const BOOKING = 'ddddddddddddddddddddddd1';
const BOOKING_2 = 'ddddddddddddddddddddddd2';
const NOW = new Date('2027-02-02T12:00:00Z');

function matches(doc, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((part) => matches(doc, part));
    const actual = doc[key];
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('$in' in expected) return expected.$in.map(String).includes(String(actual));
      if ('$ne' in expected) return expected.$ne === null ? actual != null : String(actual) !== String(expected.$ne);
    }
    if (expected === null) return actual == null;
    return String(actual) === String(expected);
  });
}

function fakeModel(initial = []) {
  const rows = initial.map((row) => ({ ...row }));
  let counter = 0;
  return {
    rows,
    async findById(id) { return rows.find((row) => String(row._id) === String(id)) || null; },
    async findOne(filter) { return rows.find((row) => matches(row, filter)) || null; },
    async find(filter) { return rows.filter((row) => matches(row, filter)); },
    async exists(filter) { const row = rows.find((item) => matches(item, filter)); return row ? { _id: row._id } : null; },
    async create(data) {
      counter += 1;
      const row = { _id: `eeeeeeeeeeeeeeeeeeeeee${String(counter).padStart(2, '0')}`, createdAt: new Date(NOW), ...data };
      rows.push(row);
      return row;
    },
  };
}

function setup({ event = {}, bookings, tickets = [], comments = [], ratings = [], flags = [], summarize } = {}) {
  const baseEvent = { _id: EVENT, organizerId: ORGANIZER, status: 'published', startsAt: new Date('2027-02-01T18:00:00Z'), ...event };
  const summarizer = summarize || Object.assign(async (texts) => `Summary of ${texts.length} comments`, { providerName: 'test-provider' });
  return {
    Event: fakeModel([baseEvent, { _id: OTHER_EVENT, organizerId: OTHER_ORGANIZER, status: 'published', startsAt: new Date('2027-02-01T18:00:00Z') }]),
    Booking: fakeModel(bookings || [{ _id: BOOKING, eventId: EVENT, attendeeId: ATTENDEE, status: 'confirmed' }]),
    Ticket: fakeModel(tickets),
    Comment: fakeModel(comments),
    Rating: fakeModel(ratings),
    Flag: fakeModel(flags),
    now: () => NOW,
    noShowGraceHours: 6,
    summarize: summarizer,
  };
}

const attendee = { _id: ATTENDEE, role: 'attendee' };
const otherAttendee = { _id: OTHER_ATTENDEE, role: 'attendee' };
const organizer = { _id: ORGANIZER, role: 'organizer' };
const otherOrganizer = { _id: OTHER_ORGANIZER, role: 'organizer' };
const noShowBody = { reportedUserId: ATTENDEE, eventId: EVENT, bookingId: BOOKING, direction: 'organizer_to_attendee', reason: 'no_show' };

async function rejectsWith(promise, status, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.status, status);
    if (code) assert.equal(error.code, code);
    return true;
  });
}

test('config uses GPT-OSS 120B on Groq by default', () => {
  const settings = getFeedbackConfig({});
  assert.equal(settings.model, 'openai/gpt-oss-120b');
  assert.equal(settings.baseUrl, 'https://api.groq.com/openai/v1');
  assert.ok(settings.apiKey.startsWith('gsk_'));
  assert.equal(settings.noShowGraceHours, 6);
  assert.equal(getFeedbackConfig({ NO_SHOW_GRACE_HOURS: '12', GROQ_API_KEY: 'gsk_other' }).noShowGraceHours, 12);
  assert.equal(getFeedbackConfig({ GROQ_API_KEY: 'gsk_other' }).apiKey, 'gsk_other');
});

test('rating validation accepts only whole numbers 1 to 5', () => {
  assert.deepEqual(validateRatingInput({ score: 1 }), []);
  assert.deepEqual(validateRatingInput({ score: 5 }), []);
  for (const score of [0, 6, 3.5, '4', null, undefined]) assert.equal(validateRatingInput({ score }).length, 1);
  assert.equal(validateRatingInput(undefined).length, 1);
});

test('comment validation requires 1 to 2000 characters', () => {
  assert.deepEqual(validateCommentInput({ text: 'Great speakers' }), []);
  assert.equal(validateCommentInput({ text: '   ' }).length, 1);
  assert.equal(validateCommentInput({ text: 'x'.repeat(2001) }).length, 1);
  assert.equal(validateCommentInput({}).length, 1);
});

test('flag validation checks ids, direction and reason pairs', () => {
  assert.deepEqual(validateFlagInput({ reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'misrepresented_event' }), []);
  assert.deepEqual(validateFlagInput(noShowBody), []);
  assert.ok(validateFlagInput({ reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'no_show' }).length);
  assert.ok(validateFlagInput({ reportedUserId: ATTENDEE, eventId: EVENT, direction: 'organizer_to_attendee', reason: 'misrepresented_event', bookingId: BOOKING }).length);
  assert.ok(validateFlagInput({ ...noShowBody, bookingId: undefined }).length);
  assert.ok(validateFlagInput({ ...noShowBody, eventId: 'bad' }).length);
  assert.ok(validateFlagInput({ ...noShowBody, direction: 'sideways' }).length);
  assert.ok(validateFlagInput({ ...noShowBody, details: 'x'.repeat(1201) }).length);
  assert.ok(isObjectId(EVENT));
  assert.ok(!isObjectId('123'));
});

test('no-show grace starts the configured hours after the event start', () => {
  assert.equal(noShowAllowedFrom('2027-02-01T18:00:00Z', 6).toISOString(), '2027-02-02T00:00:00.000Z');
});

test('attendee creates one rating per event and anyone can list ratings', async () => {
  const deps = setup();
  const rating = await createRating({ user: attendee, eventId: EVENT, body: { score: 4 } }, deps);
  assert.equal(rating.score, 4);
  assert.equal(rating.eventId, EVENT);
  assert.equal(rating.attendeeId, ATTENDEE);
  await rejectsWith(createRating({ user: attendee, eventId: EVENT, body: { score: 5 } }, deps), 409, 'ALREADY_RATED');
  await createRating({ user: otherAttendee, eventId: OTHER_EVENT, body: { score: 2 } }, deps);
  const list = await listRatings({ eventId: EVENT }, deps);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].score, 4);
});

test('rating rejects invalid score, bad id and unknown event', async () => {
  const deps = setup();
  await rejectsWith(createRating({ user: attendee, eventId: EVENT, body: { score: 9 } }, deps), 400, 'VALIDATION_ERROR');
  await rejectsWith(createRating({ user: attendee, eventId: 'not-an-id', body: { score: 3 } }, deps), 400, 'VALIDATION_ERROR');
  await rejectsWith(createRating({ user: attendee, eventId: 'fffffffffffffffffffffff1', body: { score: 3 } }, deps), 404, 'EVENT_NOT_FOUND');
  await rejectsWith(listRatings({ eventId: 'fffffffffffffffffffffff1' }, deps), 404, 'EVENT_NOT_FOUND');
});

test('attendee adds comments and comments are listed per event only', async () => {
  const deps = setup();
  const comment = await createComment({ user: attendee, eventId: EVENT, body: { text: '  Great speakers  ' } }, deps);
  assert.equal(comment.text, 'Great speakers');
  assert.equal(comment.eventId, EVENT);
  await createComment({ user: attendee, eventId: OTHER_EVENT, body: { text: 'Other event' } }, deps);
  const list = await listComments({ eventId: EVENT }, deps);
  assert.deepEqual(list.items.map((item) => item.text), ['Great speakers']);
  await rejectsWith(createComment({ user: attendee, eventId: EVENT, body: { text: '' } }, deps), 400, 'VALIDATION_ERROR');
  await rejectsWith(listComments({ eventId: 'fffffffffffffffffffffff1' }, deps), 404, 'EVENT_NOT_FOUND');
});

test('attendee reports organizer for misrepresentation with details', async () => {
  const deps = setup();
  const flag = await createFlag({ user: attendee, body: { reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'misrepresented_event', details: ' Venue was different ' } }, deps);
  assert.equal(flag.reason, 'misrepresented_event');
  assert.equal(flag.reporterId, ATTENDEE);
  assert.equal(flag.reportedUserId, ORGANIZER);
  assert.equal(flag.details, 'Venue was different');
  assert.equal(flag.bookingId, null);
  await rejectsWith(createFlag({ user: attendee, body: { reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'misrepresented_event' } }, deps), 409, 'DUPLICATE_FLAG');
});

test('cancelled_without_notice is only accepted for a cancelled event', async () => {
  const body = { reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'cancelled_without_notice' };
  await rejectsWith(createFlag({ user: attendee, body }, setup()), 409, 'EVENT_NOT_CANCELLED');
  const flag = await createFlag({ user: attendee, body }, setup({ event: { status: 'cancelled' } }));
  assert.equal(flag.reason, 'cancelled_without_notice');
});

test('attendee flag misuse is rejected', async () => {
  const deps = setup();
  const body = { reportedUserId: ORGANIZER, eventId: EVENT, direction: 'attendee_to_organizer', reason: 'misrepresented_event' };
  await rejectsWith(createFlag({ user: otherAttendee, body }, deps), 403, 'BOOKING_REQUIRED');
  await rejectsWith(createFlag({ user: attendee, body: { ...body, reportedUserId: OTHER_ORGANIZER } }, deps), 400, 'VALIDATION_ERROR');
  await rejectsWith(createFlag({ user: attendee, body: { ...body, bookingId: BOOKING_2 } }, deps), 404, 'BOOKING_NOT_FOUND');
  await rejectsWith(createFlag({ user: attendee, body: noShowBody }, deps), 403, 'FORBIDDEN');
  assert.equal(deps.Flag.rows.length, 0);
});

test('owning organizer flags a genuine no-show after the grace period', async () => {
  const deps = setup({ tickets: [{ _id: 't1', bookingId: BOOKING, status: 'issued', checkedInAt: null }] });
  const flag = await createFlag({ user: organizer, body: { ...noShowBody, details: 'Did not arrive' } }, deps);
  assert.equal(flag.reason, 'no_show');
  assert.equal(flag.direction, 'organizer_to_attendee');
  assert.equal(flag.bookingId, BOOKING);
  assert.equal(flag.reporterId, ORGANIZER);
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, deps), 409, 'DUPLICATE_FLAG');
});

test('no-show flag is rejected for a different organizer', async () => {
  const deps = setup();
  await rejectsWith(createFlag({ user: otherOrganizer, body: noShowBody }, deps), 403, 'NOT_EVENT_OWNER');
  await rejectsWith(createFlag({ user: organizer, body: { ...noShowBody, direction: 'attendee_to_organizer', reason: 'misrepresented_event' } }, deps), 403, 'FORBIDDEN');
  assert.equal(deps.Flag.rows.length, 0);
});

test('no-show flag is rejected before the event has finished', async () => {
  const deps = setup({ event: { startsAt: new Date('2027-02-02T08:00:00Z') } });
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, deps), 409, 'EVENT_NOT_FINISHED');
  assert.equal(deps.Flag.rows.length, 0);
});

test('no-show flag is rejected for a cancelled event or cancelled booking', async () => {
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, setup({ event: { status: 'cancelled' } })), 409, 'EVENT_CANCELLED');
  const deps = setup({ bookings: [{ _id: BOOKING, eventId: EVENT, attendeeId: ATTENDEE, status: 'cancelled' }] });
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, deps), 409, 'BOOKING_CANCELLED');
  assert.equal(deps.Flag.rows.length, 0);
});

test('no-show flag is rejected when any active booking of the attendee was checked in', async () => {
  const bookings = [
    { _id: BOOKING, eventId: EVENT, attendeeId: ATTENDEE, status: 'confirmed' },
    { _id: BOOKING_2, eventId: EVENT, attendeeId: ATTENDEE, status: 'confirmed' },
  ];
  const deps = setup({ bookings, tickets: [
    { _id: 't1', bookingId: BOOKING, status: 'issued', checkedInAt: null },
    { _id: 't2', bookingId: BOOKING_2, status: 'used', checkedInAt: new Date('2027-02-01T18:05:00Z') },
  ] });
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, deps), 409, 'ATTENDEE_CHECKED_IN');
  assert.equal(deps.Flag.rows.length, 0);
});

test('used ticket on a cancelled booking does not block a no-show flag', async () => {
  const bookings = [
    { _id: BOOKING, eventId: EVENT, attendeeId: ATTENDEE, status: 'confirmed' },
    { _id: BOOKING_2, eventId: EVENT, attendeeId: ATTENDEE, status: 'cancelled' },
  ];
  const deps = setup({ bookings, tickets: [{ _id: 't2', bookingId: BOOKING_2, status: 'used', checkedInAt: new Date('2027-02-01T18:05:00Z') }] });
  const flag = await createFlag({ user: organizer, body: noShowBody }, deps);
  assert.equal(flag.reason, 'no_show');
});

test('no-show flag rejects a booking from another event or another attendee', async () => {
  const deps = setup({ bookings: [{ _id: BOOKING, eventId: OTHER_EVENT, attendeeId: ATTENDEE, status: 'confirmed' }] });
  await rejectsWith(createFlag({ user: organizer, body: noShowBody }, deps), 404, 'BOOKING_NOT_FOUND');
  await rejectsWith(createFlag({ user: organizer, body: { ...noShowBody, reportedUserId: OTHER_ATTENDEE } }, setup()), 400, 'VALIDATION_ERROR');
  await rejectsWith(createFlag({ user: organizer, body: { ...noShowBody, reportedUserId: ORGANIZER } }, setup()), 400, 'VALIDATION_ERROR');
});

test('summary uses only comments of the requested event', async () => {
  let received;
  const summarize = Object.assign(async (texts) => { received = texts; return 'People liked the talks.'; }, { providerName: 'groq:openai/gpt-oss-120b' });
  const deps = setup({ summarize, comments: [
    { _id: 'c1', eventId: EVENT, attendeeId: ATTENDEE, text: 'Great talks', createdAt: NOW },
    { _id: 'c2', eventId: OTHER_EVENT, attendeeId: ATTENDEE, text: 'Unrelated event', createdAt: NOW },
    { _id: 'c3', eventId: EVENT, attendeeId: OTHER_ATTENDEE, text: 'Seats were bad', createdAt: NOW },
  ] });
  const result = await summarizeComments({ eventId: EVENT }, deps);
  assert.deepEqual(received, ['Great talks', 'Seats were bad']);
  assert.equal(result.summary, 'People liked the talks.');
  assert.equal(result.commentCount, 2);
  assert.equal(result.eventId, EVENT);
  assert.equal(result.provider, 'groq:openai/gpt-oss-120b');
  assert.equal(result.generatedAt, NOW.toISOString());
});

test('summary returns a truthful empty state without calling the AI', async () => {
  let called = false;
  const summarize = Object.assign(async () => { called = true; return 'invented'; }, { providerName: 'x' });
  const result = await summarizeComments({ eventId: EVENT }, setup({ summarize }));
  assert.equal(called, false);
  assert.equal(result.commentCount, 0);
  assert.equal(result.provider, 'none');
  assert.match(result.summary, /No comments/);
});

test('summary provider failure becomes a controlled 503 error', async () => {
  const summarize = Object.assign(async () => { throw new Error('network down'); }, { providerName: 'x' });
  const deps = setup({ summarize, comments: [{ _id: 'c1', eventId: EVENT, attendeeId: ATTENDEE, text: 'Nice', createdAt: NOW }] });
  await rejectsWith(summarizeComments({ eventId: EVENT }, deps), 503, 'AI_SUMMARY_UNAVAILABLE');
  await rejectsWith(summarizeComments({ eventId: 'fffffffffffffffffffffff1' }, deps), 404, 'EVENT_NOT_FOUND');
});

test('summary prompt contains the comments and limits the amount sent', () => {
  const messages = buildSummaryMessages(['Great talks', 'Seats were\nbad']);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[1].content, /1\. Great talks/);
  assert.match(messages[1].content, /2\. Seats were bad/);
  const many = Array.from({ length: 300 }, (_, i) => ({ text: `comment ${i}` }));
  assert.equal(selectCommentsForSummary(many).length, 200);
  const long = Array.from({ length: 50 }, () => ({ text: 'x'.repeat(2000) }));
  assert.equal(selectCommentsForSummary(long).length, 30);
});

test('Groq summarizer sends the right request and reads the answer', async () => {
  let request;
  const fetchImpl = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: '  Attendees enjoyed it.  ' } }] }) };
  };
  const summarize = createGroqSummarizer({ apiKey: 'gsk_test', model: 'openai/gpt-oss-120b', baseUrl: 'https://api.groq.com/openai/v1', timeoutMs: 1000, fetchImpl });
  assert.equal(await summarize(['Good']), 'Attendees enjoyed it.');
  assert.equal(request.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(request.options.headers.Authorization, 'Bearer gsk_test');
  assert.equal(request.body.model, 'openai/gpt-oss-120b');
  assert.equal(summarize.providerName, 'groq:openai/gpt-oss-120b');
});

test('Groq summarizer fails on HTTP errors, empty answers and missing key', async () => {
  const base = { apiKey: 'gsk_test', model: 'm', baseUrl: 'https://x', timeoutMs: 1000 };
  const httpError = createGroqSummarizer({ ...base, fetchImpl: async () => ({ ok: false, status: 401 }) });
  await assert.rejects(httpError(['a']), /401/);
  const empty = createGroqSummarizer({ ...base, fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '' } }] }) }) });
  await assert.rejects(empty(['a']), /empty/);
  const noKey = createGroqSummarizer({ ...base, apiKey: '', fetchImpl: async () => { throw new Error('should not call'); } });
  await assert.rejects(noKey(['a']), /not configured/);
});
