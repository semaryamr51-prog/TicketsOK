import { AppError } from '../../shared/errors.js';
import {
  isObjectId,
  validateRatingInput,
  validateCommentInput,
  serializeRating,
  serializeComment,
} from './rules.js';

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
    throw new AppError(409, 'CONFLICT', 'You have already rated this event');
  }
  try {
    const rating = await deps.Rating.create({ eventId: event._id, attendeeId: user._id, score: body.score });
    return serializeRating(rating);
  } catch (error) {
    if (error?.code === 11000) throw new AppError(409, 'CONFLICT', 'You have already rated this event');
    throw error;
  }
}

export async function listRatings({ eventId }, deps) {
  const event = await loadEvent(deps.Event, eventId);
  const ratings = await deps.Rating.find({ eventId: event._id }, null, { sort: { createdAt: 1, _id: 1 } });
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
  const comments = await deps.Comment.find({ eventId: event._id }, null, { sort: { createdAt: 1, _id: 1 } });
  return { items: comments.map(serializeComment) };
}
