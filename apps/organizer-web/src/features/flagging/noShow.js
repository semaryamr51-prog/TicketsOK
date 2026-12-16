export const NO_SHOW_DETAILS_MAX = 1200;

export function validateNoShowDetails(details) {
  if (String(details ?? '').trim().length > NO_SHOW_DETAILS_MAX) return `The explanation can be at most ${NO_SHOW_DETAILS_MAX} characters.`;
  return '';
}

export function buildNoShowFlag({ eventId, bookingId, attendeeId, details }) {
  const body = {
    reportedUserId: String(attendeeId),
    eventId: String(eventId),
    direction: 'organizer_to_attendee',
    reason: 'no_show',
  };
  if (bookingId) body.bookingId = String(bookingId);
  const text = String(details ?? '').trim();
  if (text) body.details = text;
  return body;
}

export function noShowErrorMessage(error) {
  if (!error) return '';
  const server = String(error.message || '');
  if (error.status === 0 || error.status === undefined) return server || 'Could not connect to Tickets OK. Check your connection and try again.';
  if (error.status === 401) return 'Your session has ended. Sign in again to continue.';
  if (error.status === 403) return 'You can only flag attendees of events that you organize.';
  if (error.status === 404) return 'This event could not be found.';
  if (error.code === 'NO_SHOW_NOT_ELIGIBLE') {
    if (/checked-in/i.test(server)) return 'Not allowed: this attendee checked in with a ticket, so they are not a no-show.';
    if (/cancelled or has not started/i.test(server)) return 'Not allowed yet: the event has not started, or it was cancelled.';
    if (/confirmed booking/i.test(server)) return 'Not allowed: this attendee has no confirmed booking for this event.';
    return `Not allowed: ${server}`;
  }
  if (error.status === 400) return server ? `The report was rejected: ${server}` : 'The report was rejected.';
  if (error.status >= 500) return 'Something went wrong on the server. Please try again.';
  return server || 'The flag could not be submitted.';
}
