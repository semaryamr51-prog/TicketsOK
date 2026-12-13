export const COMMENT_MAX = 2000;
export const DETAILS_MAX = 1200;

export const ORGANIZER_FLAG_REASONS = [
  { value: 'cancelled_without_notice', label: 'Cancelled without notice', hint: 'The event was cancelled and attendees were not told in time.' },
  { value: 'misrepresented_event', label: 'Event was misrepresented', hint: 'The event was different from what was advertised.' },
];

export function validateScore(score) {
  if (!Number.isInteger(score) || score < 1 || score > 5) return 'Choose a rating from 1 to 5 stars.';
  return '';
}

export function validateComment(text) {
  const value = String(text ?? '').trim();
  if (!value) return 'Write a comment before posting.';
  if (value.length > COMMENT_MAX) return `Comments can be at most ${COMMENT_MAX} characters.`;
  return '';
}

export function validateOrganizerFlag({ reason, details }) {
  const errors = {};
  if (!ORGANIZER_FLAG_REASONS.some((item) => item.value === reason)) errors.reason = 'Choose a reason for your report.';
  const value = String(details ?? '').trim();
  if (!value) errors.details = 'Explain what happened.';
  else if (value.length > DETAILS_MAX) errors.details = `The explanation can be at most ${DETAILS_MAX} characters.`;
  return errors;
}

export function ratingStats(items = []) {
  const scores = items.map((item) => Number(item.score)).filter((score) => Number.isInteger(score) && score >= 1 && score <= 5);
  const counts = [1, 2, 3, 4, 5].map((star) => scores.filter((score) => score === star).length);
  const average = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;
  return { count: scores.length, average: Math.round(average * 10) / 10, counts };
}

export function findOwnRating(items = [], userId) {
  if (!userId) return null;
  return items.find((item) => String(item.attendeeId) === String(userId)) || null;
}

export function newestFirst(items = []) {
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function feedbackErrorMessage(error, action) {
  if (!error) return '';
  if (error.status === 0 || error.status === undefined) return error.message || 'Could not connect to Tickets OK. Check your connection and try again.';
  if (error.status === 401) return 'Your session has ended. Sign in again to continue.';
  if (error.status === 403) return action === 'flag' ? 'Your account is not allowed to send this report.' : 'Only attendee accounts can do this.';
  if (error.status === 404) return 'This event could not be found. It may have been removed.';
  if (error.status === 409 && action === 'rating') return 'You have already rated this event.';
  if (error.status === 429) return 'Too many requests. Wait a minute and try again.';
  if (error.status >= 500) return 'Something went wrong on the server. Please try again.';
  return error.message || 'The request could not be completed.';
}

export function summaryErrorMessage(error) {
  if (error?.status === 429) return 'You asked for summaries too often. Wait a minute and try again.';
  if (error?.code === 'SUMMARY_UNAVAILABLE') return 'The comment summary service is not available right now.';
  if (error?.code === 'SUMMARY_PROVIDER_ERROR' || error?.status === 502) return 'The AI service did not respond. Please try again.';
  return feedbackErrorMessage(error, 'summary');
}

export function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
