export const ATTENDEE_FLAG_REASONS = ['cancelled_without_notice', 'misrepresented_event'];
export const ORGANIZER_FLAG_REASONS = ['no_show'];
export const FLAG_DIRECTIONS = {
  attendee_to_organizer: ATTENDEE_FLAG_REASONS,
  organizer_to_attendee: ORGANIZER_FLAG_REASONS,
};
export const DIRECTION_FOR_ROLE = {
  attendee: 'attendee_to_organizer',
  organizer: 'organizer_to_attendee',
};

export function isObjectId(value) {
  return typeof value === 'string' && /^[a-fA-F0-9]{24}$/.test(value);
}

export function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

export function validateRatingInput(body) {
  const issues = [];
  const score = body?.score;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5) {
    issues.push('score must be a whole number from 1 to 5');
  }
  return issues;
}

export function validateCommentInput(body) {
  const issues = [];
  const text = body?.text;
  if (typeof text !== 'string' || !text.trim()) issues.push('text is required');
  else if (text.trim().length > 2000) issues.push('text must be at most 2000 characters');
  return issues;
}

export function validateFlagInput(body) {
  const issues = [];
  if (!isObjectId(body?.reportedUserId)) issues.push('reportedUserId must be a valid id');
  if (!isObjectId(body?.eventId)) issues.push('eventId must be a valid id');
  if (body?.bookingId !== undefined && body?.bookingId !== null && !isObjectId(body.bookingId)) {
    issues.push('bookingId must be a valid id');
  }
  const allowedReasons = FLAG_DIRECTIONS[body?.direction];
  if (!allowedReasons) {
    issues.push('direction must be attendee_to_organizer or organizer_to_attendee');
  } else if (!allowedReasons.includes(body?.reason)) {
    issues.push(`reason must be one of: ${allowedReasons.join(', ')} for ${body.direction}`);
  }
  if (body?.direction === 'organizer_to_attendee' && !isObjectId(body?.bookingId)) {
    issues.push('bookingId is required for a no_show flag');
  }
  if (body?.details !== undefined && body?.details !== null) {
    if (typeof body.details !== 'string') issues.push('details must be text');
    else if (body.details.trim().length > 1200) issues.push('details must be at most 1200 characters');
  }
  return issues;
}

export function noShowAllowedFrom(startsAt, graceHours) {
  return new Date(new Date(startsAt).getTime() + graceHours * 60 * 60 * 1000);
}

export function serializeRating(doc) {
  return {
    id: String(doc._id),
    eventId: String(doc.eventId),
    attendeeId: String(doc.attendeeId),
    score: doc.score,
    createdAt: doc.createdAt,
  };
}

export function serializeComment(doc) {
  return {
    id: String(doc._id),
    eventId: String(doc.eventId),
    attendeeId: String(doc.attendeeId),
    text: doc.text,
    createdAt: doc.createdAt,
  };
}

export function serializeFlag(doc) {
  return {
    id: String(doc._id),
    reporterId: String(doc.reporterId),
    reportedUserId: String(doc.reportedUserId),
    eventId: String(doc.eventId),
    bookingId: doc.bookingId ? String(doc.bookingId) : null,
    direction: doc.direction,
    reason: doc.reason,
    details: doc.details || '',
    createdAt: doc.createdAt,
  };
}
