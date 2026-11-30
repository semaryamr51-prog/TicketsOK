import mongoose from 'mongoose';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Booking, Comment, Event, Flag, Rating, Ticket, User } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { isObjectId } from '../events/validation.js';
import { summarizeComments } from './summary.js';
import { assertNoShowEligible } from './no-show.js';
import { createRating, listRatings, createComment, listComments } from './service.js';

export const feedbackRouter = Router();
const feedbackModels = { Event, Rating, Comment };
const attendeeOnly = [authenticate, requireRole('attendee')];
const summaryLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const invalid = (message) => new AppError(400, 'VALIDATION_ERROR', message);

function validateBody(body, keys) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('Request body must be an object');
  if (Object.keys(body).some((key) => !keys.includes(key))) throw invalid('Unknown request fields');
}

async function loadEvent(id, session = null) {
  if (!isObjectId(id)) throw invalid('Invalid eventId');
  const event = await Event.findById(id).session(session);
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  return event;
}

const serializeFlag = (flag) => ({
  id: String(flag._id), reporterId: String(flag.reporterId), reportedUserId: String(flag.reportedUserId),
  eventId: String(flag.eventId), bookingId: flag.bookingId ? String(flag.bookingId) : null,
  direction: flag.direction, reason: flag.reason, details: flag.details, createdAt: flag.createdAt,
});

feedbackRouter.get('/events/:eventId/ratings', asyncHandler(async (req, res) => {
  res.json(await listRatings({ eventId: req.params.eventId }, feedbackModels));
}));

feedbackRouter.post('/events/:eventId/ratings', ...attendeeOnly, asyncHandler(async (req, res) => {
  res.status(201).json(await createRating({ user: req.user, eventId: req.params.eventId, body: req.body }, feedbackModels));
}));

feedbackRouter.get('/events/:eventId/comments', asyncHandler(async (req, res) => {
  res.json(await listComments({ eventId: req.params.eventId }, feedbackModels));
}));

feedbackRouter.post('/events/:eventId/comments', ...attendeeOnly, asyncHandler(async (req, res) => {
  res.status(201).json(await createComment({ user: req.user, eventId: req.params.eventId, body: req.body }, feedbackModels));
}));

feedbackRouter.post('/flags', authenticate, requireRole('organizer', 'attendee'), asyncHandler(async (req, res) => {
  validateBody(req.body, ['reportedUserId', 'eventId', 'bookingId', 'direction', 'reason', 'details']);
  const { reportedUserId, eventId, bookingId, direction, reason, details } = req.body;
  if (!isObjectId(reportedUserId) || !isObjectId(eventId) || (bookingId != null && !isObjectId(bookingId))) throw invalid('Invalid reference id');
  const attendeeReport = req.user.role === 'attendee';
  if ((details !== undefined && typeof details !== 'string') || (details?.trim().length ?? 0) > 1200 || (attendeeReport && !details?.trim())) throw invalid(attendeeReport ? 'details must be 1-1200 characters' : 'details must be at most 1200 characters');
  if (attendeeReport
    ? direction !== 'attendee_to_organizer' || !['cancelled_without_notice', 'misrepresented_event'].includes(reason)
    : direction !== 'organizer_to_attendee' || reason !== 'no_show') throw invalid('Reason and direction must match the reporter role');

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const event = await loadEvent(eventId, session);
      if (attendeeReport) {
        if (String(event.organizerId) !== String(new mongoose.Types.ObjectId(reportedUserId))) throw invalid('reportedUserId must identify the event organizer');
        if (bookingId && !await Booking.exists({ _id: bookingId, attendeeId: req.user._id, eventId }).session(session)) throw invalid('bookingId must belong to the reporter and event');
      } else {
        if (!event.organizerId.equals(req.user._id)) throw new AppError(403, 'FORBIDDEN', 'You do not own this event');
        assertNoShowEligible(event);
        if (!await User.exists({ _id: reportedUserId, role: 'attendee' }).session(session)) throw invalid('reportedUserId must identify an attendee');
        const bookings = await Booking.find({ eventId, attendeeId: reportedUserId, status: 'confirmed' }).session(session);
        if (!bookings.length || (bookingId && !bookings.some((booking) => booking._id.equals(bookingId)))) throw new AppError(409, 'NO_SHOW_NOT_ELIGIBLE', 'A confirmed booking for this attendee and event is required');
        const used = await Ticket.exists({ bookingId: { $in: bookings.map((booking) => booking._id) }, $or: [{ status: 'used' }, { checkedInAt: { $ne: null } }] }).session(session);
        if (used) throw new AppError(409, 'NO_SHOW_NOT_ELIGIBLE', 'Attendee has a checked-in ticket');
        await Event.updateOne({ _id: event._id }, { $currentDate: { updatedAt: true } }, { session });
        await Booking.updateMany({ _id: { $in: bookings.map((booking) => booking._id) } }, { $currentDate: { updatedAt: true } }, { session });
      }
      const [flag] = await Flag.create([{
        reporterId: req.user._id, reportedUserId, eventId, bookingId: bookingId ?? null,
        direction, reason, details: details?.trim() ?? '',
      }], { session });
      result = flag;
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json(serializeFlag(result));
}));

feedbackRouter.get('/events/:eventId/comments/summary', ...attendeeOnly, summaryLimiter, asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.eventId);
  const comments = await Comment.find({ eventId: event._id }).sort({ createdAt: 1, _id: 1 }).select('text').lean();
  const result = await summarizeComments(comments);
  res.json({ eventId: String(event._id), ...result, commentCount: comments.length, generatedAt: new Date() });
}));
