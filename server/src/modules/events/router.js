import { Router } from 'express';
import { Event, TicketType } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { isObjectId, validateEventInput, validateTicketTypeInput } from './validation.js';
import { serializeEvent, serializeTicketType } from './serializers.js';
import { qrRouter } from '../qr/router.js';

// M2: أحداث الأورجنايزر + أنواع التذاكر. (GET /api/events و GET /api/events/:id بتاعة M3)
export const eventsRouter = Router();
const organizerOnly = [authenticate, requireRole('organizer')];

function parseId(value, label) {
  if (!isObjectId(value)) throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}`);
  return value;
}

// بيجيب الحدث ويتأكد إن المستخدم الحالي هو صاحبه (الـ ownership بيتفحص في الباك إند مش الواجهة)
async function loadOwnedEvent(eventId, user) {
  const event = await Event.findById(parseId(eventId, 'eventId'));
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  if (String(event.organizerId) !== String(user._id)) throw new AppError(403, 'FORBIDDEN', 'You do not own this event');
  return event;
}

const assertPublished = (event) => {
  if (event.status === 'cancelled') throw new AppError(409, 'EVENT_CANCELLED', 'Event is cancelled');
};

// ---------- إنشاء حدث ----------
eventsRouter.post('/events', ...organizerOnly, asyncHandler(async (req, res) => {
  const { issues, value } = validateEventInput(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event', issues);
  // organizerId بييجي من التوكن دايماً، مش من الـ body
  const event = await Event.create({ ...value, organizerId: req.user._id });
  res.status(201).json(serializeEvent(event, []));
}));

// ---------- أحداثي أنا بس ----------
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

// ---------- تعديل حدث (للمالك فقط، ومش بيلمس المخزون) ----------
eventsRouter.patch('/events/:eventId', ...organizerOnly, asyncHandler(async (req, res) => {
  const event = await loadOwnedEvent(req.params.eventId, req.user);
  assertPublished(event);
  const { issues, value } = validateEventInput(req.body, { partial: true });
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event update', issues);
  // الشرط status:'published' جوه نفس الـ update عشان لو اتلغى في نفس اللحظة التعديل يفشل
  const updated = await Event.findOneAndUpdate(
    { _id: event._id, organizerId: req.user._id, status: 'published' },
    { $set: value },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError(409, 'EVENT_CANCELLED', 'Event is cancelled');
  const types = await TicketType.find({ eventId: updated._id }).sort({ createdAt: 1 });
  res.json(serializeEvent(updated, types));
}));

// ---------- إلغاء حدث ----------
// عملية ذرية على مستند واحد: published -> cancelled مرة واحدة بس.
// M4 لازم يتأكد من status:'published' جوه نفس عملية الحجز/التشيك-إن (حسب العقد).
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

// ---------- إضافة نوع تذكرة ----------
eventsRouter.post('/events/:eventId/ticket-types', ...organizerOnly, asyncHandler(async (req, res) => {
  const event = await loadOwnedEvent(req.params.eventId, req.user);
  assertPublished(event);
  const { issues, value } = validateTicketTypeInput(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid ticket type', issues);
  // soldCount بيبدأ 0 من الـ model؛ الاسم المكرر في نفس الحدث بيرجع 409 من errorHandler
  const type = await TicketType.create({ ...value, eventId: event._id });
  res.status(201).json(serializeTicketType(type));
}));

// ---------- تعديل نوع تذكرة (الاسم/السعر/السعة) ----------
// ملحوظة: endpoint إضافي مش في openapi الحالي — لازم M1 يضيفه للعقد.
// حماية السعة: الشرط soldCount <= capacity الجديدة جوه نفس الـ update (ذري)،
// فمفيش سباق مع M4 اللي بيزوّد soldCount بشرط ذري على نفس المستند.
eventsRouter.patch('/events/:eventId/ticket-types/:ticketTypeId', ...organizerOnly, asyncHandler(async (req, res) => {
  const event = await loadOwnedEvent(req.params.eventId, req.user);
  assertPublished(event);
  const ticketTypeId = parseId(req.params.ticketTypeId, 'ticketTypeId');
  const { issues, value } = validateTicketTypeInput(req.body, { partial: true });
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid ticket type update', issues);

  const filter = { _id: ticketTypeId, eventId: event._id };
  if (value.capacity !== undefined) filter.soldCount = { $lte: value.capacity };
  const updated = await TicketType.findOneAndUpdate(filter, { $set: value }, { new: true, runValidators: true });
  if (!updated) {
    const exists = await TicketType.exists({ _id: ticketTypeId, eventId: event._id });
    if (!exists) throw new AppError(404, 'TICKET_TYPE_NOT_FOUND', 'Ticket type not found for this event');
    throw new AppError(409, 'CAPACITY_BELOW_SOLD', 'Capacity cannot be lower than tickets already allocated');
  }
  res.json(serializeTicketType(updated));
}));

// QR adapter (M2) — بيتركّب هنا عشان مانلمسش app.js بتاع M1
eventsRouter.use(qrRouter);
