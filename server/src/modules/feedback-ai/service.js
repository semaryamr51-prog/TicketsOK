import { AppError } from '../../shared/errors.js';
import {
  DIRECTION_FOR_ROLE,
  isObjectId,
  sameId,
  validateRatingInput,
  validateCommentInput,
  validateFlagInput,
  noShowAllowedFrom,
  serializeRating,
  serializeComment,
  serializeFlag,
} from './rules.js';
import { selectCommentsForSummary } from './ai-summary.js';

async function loadEvent(Event, eventId) {
  if (!isObjectId(eventId)) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event id', ['eventId must be a valid id']);
  const event = await Event.findById(eventId);
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  return event;
}

export async function createRating({ user, eventId, body }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const issues = validateRatingInput(body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid rating', issues);
  if (await deps.Rating.exists({ eventId: event._id, attendeeId: user._id })) {
    throw new AppError(409, 'ALREADY_RATED', 'You have already rated this event');
  }
  try {
    const rating = await deps.Rating.create({ eventId: event._id, attendeeId: user._id, score: body.score });
    return serializeRating(rating);
  } catch (error) {
    if (error?.code === 11000) throw new AppError(409, 'ALREADY_RATED', 'You have already rated this event');
    throw error;
  }
}

export async function listRatings({ eventId }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const ratings = await deps.Rating.find({ eventId: event._id }, null, { sort: { createdAt: -1 } });
  return { items: ratings.map(serializeRating) };
}

export async function createComment({ user, eventId, body }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const issues = validateCommentInput(body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid comment', issues);
  const comment = await deps.Comment.create({ eventId: event._id, attendeeId: user._id, text: body.text.trim() });
  return serializeComment(comment);
}

export async function listComments({ eventId }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const comments = await deps.Comment.find({ eventId: event._id }, null, { sort: { createdAt: -1 } });
  return { items: comments.map(serializeComment) };
}

async function checkAttendeeFlag({ user, body, event }, deps) {
  if (!sameId(body.reportedUserId, event.organizerId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid flag', ['reportedUserId must be the organizer of this event']);
  }
  if (body.bookingId) {
    const booking = await deps.Booking.findOne({ _id: body.bookingId, eventId: event._id, attendeeId: user._id });
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found for you at this event');
  } else if (!(await deps.Booking.exists({ eventId: event._id, attendeeId: user._id }))) {
    throw new AppError(403, 'BOOKING_REQUIRED', 'Only attendees who booked this event can report its organizer');
  }
  if (body.reason === 'cancelled_without_notice' && event.status !== 'cancelled') {
    throw new AppError(409, 'EVENT_NOT_CANCELLED', 'This reason can only be used for a cancelled event');
  }
  if (await deps.Flag.exists({ reporterId: user._id, eventId: event._id, reason: body.reason })) {
    throw new AppError(409, 'DUPLICATE_FLAG', 'You have already submitted this report for this event');
  }
}

async function checkNoShowFlag({ user, body, event }, deps) {
  if (!sameId(event.organizerId, user._id)) {
    throw new AppError(403, 'NOT_EVENT_OWNER', 'Only the organizer of this event can flag a no-show');
  }
  if (event.status === 'cancelled') {
    throw new AppError(409, 'EVENT_CANCELLED', 'No-show flags are not allowed for a cancelled event');
  }
  const allowedFrom = noShowAllowedFrom(event.startsAt, deps.noShowGraceHours);
  if (deps.now() < allowedFrom) {
    throw new AppError(409, 'EVENT_NOT_FINISHED', `No-show flags are allowed from ${allowedFrom.toISOString()}`);
  }
  const booking = await deps.Booking.findOne({ _id: body.bookingId, eventId: event._id });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found for this event');
  if (!sameId(booking.attendeeId, body.reportedUserId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid flag', ['reportedUserId must be the attendee of this booking']);
  }
  if (booking.status === 'cancelled') {
    throw new AppError(409, 'BOOKING_CANCELLED', 'A cancelled booking cannot be flagged as a no-show');
  }
  const activeBookings = await deps.Booking.find({ eventId: event._id, attendeeId: booking.attendeeId, status: { $ne: 'cancelled' } }, '_id');
  const bookingIds = activeBookings.map((item) => item._id);
  const checkedIn = await deps.Ticket.exists({
    bookingId: { $in: bookingIds },
    $or: [{ status: 'used' }, { checkedInAt: { $ne: null } }],
  });
  if (checkedIn) throw new AppError(409, 'ATTENDEE_CHECKED_IN', 'This attendee checked in to the event and is not a no-show');
  if (await deps.Flag.exists({ eventId: event._id, reportedUserId: booking.attendeeId, reason: 'no_show' })) {
    throw new AppError(409, 'DUPLICATE_FLAG', 'This attendee is already flagged as a no-show for this event');
  }
}

export async function createFlag({ user, body }, deps) {
  const issues = validateFlagInput(body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid flag', issues);
  if (body.direction !== DIRECTION_FOR_ROLE[user.role]) {
    throw new AppError(403, 'FORBIDDEN', `Your role can only submit ${DIRECTION_FOR_ROLE[user.role]} flags`);
  }
  if (sameId(body.reportedUserId, user._id)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid flag', ['You cannot flag yourself']);
  }
  const event = await loadEvent(deps.Event, body.eventId);
  if (body.direction === 'attendee_to_organizer') await checkAttendeeFlag({ user, body, event }, deps);
  else await checkNoShowFlag({ user, body, event }, deps);
  const flag = await deps.Flag.create({
    reporterId: user._id,
    reportedUserId: body.reportedUserId,
    eventId: event._id,
    bookingId: body.bookingId || null,
    direction: body.direction,
    reason: body.reason,
    details: typeof body.details === 'string' ? body.details.trim() : '',
  });
  return serializeFlag(flag);
}

export async function summarizeComments({ eventId }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const comments = await deps.Comment.find({ eventId: event._id }, null, { sort: { createdAt: -1 } });
  const texts = selectCommentsForSummary(comments);
  if (!texts.length) {
    return {
      eventId: String(event._id),
      summary: 'No comments have been posted for this event yet, so there is nothing to summarize.',
      commentCount: 0,
      generatedAt: deps.now().toISOString(),
      provider: 'none',
    };
  }
  let summary;
  try {
    summary = await deps.summarize(texts);
  } catch (error) {
    const failure = new AppError(503, 'AI_SUMMARY_UNAVAILABLE', 'The AI summary service is not available right now. Please try again later.');
    failure.cause = error;
    throw failure;
  }
  return {
    eventId: String(event._id),
    summary,
    commentCount: texts.length,
    generatedAt: deps.now().toISOString(),
    provider: deps.summarize.providerName || 'ai',
  };
}
