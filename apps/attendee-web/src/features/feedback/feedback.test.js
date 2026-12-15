import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMENT_MAX, DETAILS_MAX, feedbackErrorMessage, findOwnRating, newestFirst, ratingStats, summaryErrorMessage, validateComment, validateOrganizerFlag, validateScore } from './feedbackApi.js';
import { buildNoShowFlag, noShowErrorMessage, validateNoShowDetails } from '../../../../organizer-web/src/features/flagging/noShow.js';

test('rating score must be a whole number from 1 to 5', () => {
  for (const score of [1, 2, 3, 4, 5]) assert.equal(validateScore(score), '');
  for (const score of [0, 6, 3.5, '4', null, undefined]) assert.notEqual(validateScore(score), '');
});

test('comment must have 1 to 2000 characters after trimming', () => {
  assert.equal(validateComment('Great show'), '');
  assert.notEqual(validateComment('   '), '');
  assert.notEqual(validateComment(''), '');
  assert.equal(validateComment('x'.repeat(COMMENT_MAX)), '');
  assert.notEqual(validateComment('x'.repeat(COMMENT_MAX + 1)), '');
});

test('organizer report needs an allowed reason and an explanation', () => {
  assert.deepEqual(validateOrganizerFlag({ reason: 'misrepresented_event', details: 'Venue changed' }), {});
  assert.deepEqual(validateOrganizerFlag({ reason: 'cancelled_without_notice', details: 'No email' }), {});
  assert.ok(validateOrganizerFlag({ reason: 'no_show', details: 'x' }).reason);
  assert.ok(validateOrganizerFlag({ reason: 'misrepresented_event', details: '  ' }).details);
  assert.ok(validateOrganizerFlag({ reason: 'misrepresented_event', details: 'x'.repeat(DETAILS_MAX + 1) }).details);
});

test('rating stats average only valid scores', () => {
  assert.deepEqual(ratingStats([]), { count: 0, average: 0, counts: [0, 0, 0, 0, 0] });
  const stats = ratingStats([{ score: 5 }, { score: 4 }, { score: 4 }]);
  assert.equal(stats.count, 3);
  assert.equal(stats.average, 4.3);
  assert.deepEqual(stats.counts, [0, 0, 0, 2, 1]);
});

test('own rating is found by attendee id', () => {
  const items = [{ attendeeId: 'a1', score: 3 }, { attendeeId: 'a2', score: 5 }];
  assert.equal(findOwnRating(items, 'a2').score, 5);
  assert.equal(findOwnRating(items, 'a9'), null);
  assert.equal(findOwnRating(items, undefined), null);
});

test('comments are shown newest first without changing the original list', () => {
  const items = [{ id: 1, createdAt: '2026-12-01T10:00:00Z' }, { id: 2, createdAt: '2026-12-02T10:00:00Z' }];
  assert.deepEqual(newestFirst(items).map((item) => item.id), [2, 1]);
  assert.deepEqual(items.map((item) => item.id), [1, 2]);
});

test('error messages are clear for each failure', () => {
  assert.match(feedbackErrorMessage({ status: 409 }, 'rating'), /already rated/);
  assert.match(feedbackErrorMessage({ status: 401 }), /Sign in/);
  assert.match(feedbackErrorMessage({ status: 403 }, 'rating'), /attendee/);
  assert.match(feedbackErrorMessage({ status: 404 }), /could not be found/);
  assert.match(feedbackErrorMessage({ status: 400, message: 'Invalid comment' }, 'comment'), /Invalid comment/);
  assert.match(summaryErrorMessage({ status: 503, code: 'SUMMARY_UNAVAILABLE' }), /not available/);
  assert.match(summaryErrorMessage({ status: 502, code: 'SUMMARY_PROVIDER_ERROR' }), /did not respond/);
  assert.match(summaryErrorMessage({ status: 429 }), /Wait a minute/);
});

test('no-show flag request matches the backend contract', () => {
  assert.deepEqual(buildNoShowFlag({ eventId: 'e1', bookingId: 'b1', attendeeId: 'a1', details: '  ' }), {
    reportedUserId: 'a1', eventId: 'e1', direction: 'organizer_to_attendee', reason: 'no_show', bookingId: 'b1',
  });
  assert.equal(buildNoShowFlag({ eventId: 'e1', attendeeId: 'a1', details: ' Never came ' }).details, 'Never came');
  assert.equal(validateNoShowDetails(''), '');
  assert.notEqual(validateNoShowDetails('x'.repeat(1201)), '');
});

test('no-show errors from the server are explained', () => {
  assert.match(noShowErrorMessage({ status: 409, code: 'NO_SHOW_NOT_ELIGIBLE', message: 'Attendee has a checked-in ticket' }), /checked in/);
  assert.match(noShowErrorMessage({ status: 409, code: 'NO_SHOW_NOT_ELIGIBLE', message: 'Event is cancelled or has not started' }), /not started/);
  assert.match(noShowErrorMessage({ status: 409, code: 'NO_SHOW_NOT_ELIGIBLE', message: 'A confirmed booking for this attendee and event is required' }), /no confirmed booking/);
  assert.match(noShowErrorMessage({ status: 403, code: 'FORBIDDEN' }), /events that you organize/);
});
