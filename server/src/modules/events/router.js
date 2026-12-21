import { Router } from 'express';
import mongoose from 'mongoose';
import { Event, TicketType } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { isObjectId, validateEventInput, validateTicketTypeInput } from './validation.js';
import { serializeEvent, serializeTicketType } from './serializers.js';
import { qrRouter } from '../qr/router.js';

export const eventsRouter = Router();
const organizerOnly = [authenticate, requireRole('organizer')];

function parseId(value, label) {
  if (!isObjectId(value)) throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}`);
  return value;
}

async function loadOwnedEvent(eventId, user, session = null) {
  const event = await Event.findById(parseId(eventId, 'eventId')).session(session);
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  if (String(event.organizerId) !== String(user._id)) throw new AppError(403, 'FORBIDDEN', 'You do not own this event');
  return event;
}

const assertPublished = (event) => {
  if (event.status === 'cancelled') throw new AppError(409, 'EVENT_CANCELLED', 'Event is cancelled');
};

async function updateOwnedTicketTypes(req, operation) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const event = await loadOwnedEvent(req.params.eventId, req.user, session);
      assertPublished(event);
      await Event.updateOne({ _id: event._id }, { $currentDate: { updatedAt: true } }, { session });
      result = await operation(event, session);
    });
  } finally {
    await session.endSession();
  }
  return result;
}

eventsRouter.post('/events', ...organizerOnly, asyncHandler(async (req, res) => {
  const { issues, value } = validateEventInput(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event', issues);
  const event = await Event.create({ ...value, organizerId: req.user._id });
  res.status(201).json(serializeEvent(event, []));
}));

eventsRouter.get('/organizer/events', ...organizerOnly, asyncHandler(async (req, res) => {
  const events = await Event.find({ organizerId: req.user._id }).sort({ startsAt: -1 });
  const types = await TicketType.find({ eventId: { $in: events.map((e) => e._id) } }).sort({ createdAt: 1 });
  const byEvent = new Map();
  for (const t of types) {
    const key = String(t.eventId);
    byEvent.set(key, [...(byEvent.get(key) || []), t]);
  }
  res.json({ items: events.map((e) => serializeEvent(e, byEvent.get(String(e._id)) || [])) });
}));

eventsRouter.patch('/events/:eventId', ...organizerOnly, asyncHandler(async (req, res) => {
  const event = await loadOwnedEvent(req.params.eventId, req.user);
  assertPublished(event);
  const { issues, value } = validateEventInput(req.body, { partial: true });
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event update', issues);
  const updated = await Event.findOneAndUpdate(
    { _id: event._id, organizerId: req.user._id, status: 'published' },
    { $set: value },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError(409, 'EVENT_CANCELLED', 'Event is cancelled');
  const types = await TicketType.find({ eventId: updated._id }).sort({ createdAt: 1 });
  res.json(serializeEvent(updated, types));
}));

eventsRouter.patch('/events/:eventId/cancel', ...organizerOnly, asyncHandler(async (req, res) => {
  const event = await loadOwnedEvent(req.params.eventId, req.user);
  const updated = await Event.findOneAndUpdate(
    { _id: event._id, organizerId: req.user._id, status: 'published' },
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
    { new: true },
  );
  if (!updated) throw new AppError(409, 'EVENT_ALREADY_CANCELLED', 'Event is already cancelled');
  const types = await TicketType.find({ eventId: updated._id }).sort({ createdAt: 1 });
  res.json(serializeEvent(updated, types));
}));

eventsRouter.post('/events/:eventId/ticket-types', ...organizerOnly, asyncHandler(async (req, res) => {
  const { issues, value } = validateTicketTypeInput(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid ticket type', issues);
  const type = await updateOwnedTicketTypes(req, async (event, session) => {
    const [created] = await TicketType.create([{ ...value, eventId: event._id }], { session });
    return created;
  });
  res.status(201).json(serializeTicketType(type));
}));

eventsRouter.patch('/events/:eventId/ticket-types/:ticketTypeId', ...organizerOnly, asyncHandler(async (req, res) => {
  const ticketTypeId = parseId(req.params.ticketTypeId, 'ticketTypeId');
  const { issues, value } = validateTicketTypeInput(req.body, { partial: true });
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid ticket type update', issues);

  const updated = await updateOwnedTicketTypes(req, async (event, session) => {
    const filter = { _id: ticketTypeId, eventId: event._id };
    if (value.capacity !== undefined) filter.soldCount = { $lte: value.capacity };
    const type = await TicketType.findOneAndUpdate(filter, { $set: value }, { new: true, runValidators: true, session });
    if (!type) {
      const exists = await TicketType.exists({ _id: ticketTypeId, eventId: event._id }).session(session);
      if (!exists) throw new AppError(404, 'TICKET_TYPE_NOT_FOUND', 'Ticket type not found for this event');
      throw new AppError(409, 'CAPACITY_BELOW_SOLD', 'Capacity cannot be lower than tickets already allocated');
    }
    return type;
  });
  res.json(serializeTicketType(updated));
}));

eventsRouter.use(qrRouter);
