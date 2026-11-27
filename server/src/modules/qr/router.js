import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Booking, Event, Ticket } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { createQrPayload, verifyQrPayload, QR_VERSION } from './service.js';

// M2 QR adapter — مش بيغيّر أي حالة (لا Ticket ولا Booking). الحسم النهائي لـ M4: POST /api/tickets/check-in
export const qrRouter = Router();
const scanLimiter = rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false });

// الحضور بيجيب الـ payload اللي الواجهة هترسمه QR (التذكرة بتاعته بس)
qrRouter.get('/qr/tickets/:ticketCode', authenticate, requireRole('attendee'), asyncHandler(async (req, res) => {
  const ticket = await Ticket.findOne({ ticketCode: String(req.params.ticketCode) });
  const booking = ticket ? await Booking.findById(ticket.bookingId) : null;
  // نفس الرد 404 لو التذكرة مش موجودة أو مش بتاعته (عشان ما نكشفش وجودها)
  if (!ticket || !booking || String(booking.attendeeId) !== String(req.user._id)) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }
  const event = await Event.findById(ticket.eventId);
  if (booking.status !== 'confirmed' || ticket.status !== 'issued' || !event || event.status !== 'published') {
    throw new AppError(409, 'TICKET_NOT_ELIGIBLE', 'Ticket is used, cancelled or its event is cancelled');
  }
  res.json({
    ticketId: String(ticket._id),
    ticketCode: ticket.ticketCode,
    eventId: String(ticket.eventId),
    format: QR_VERSION,
    payload: createQrPayload(ticket.ticketCode),
  });
}));

// الأورجنايزر بيبعت اللي اتمسح من الكاميرا → بنتحقق من التوقيع ونرجّع ticketCode
// بعدها الواجهة تنادي POST /api/tickets/check-in (M4). ده مش "نجاح مسح" لوحده.
qrRouter.post('/qr/resolve', scanLimiter, authenticate, requireRole('organizer'), asyncHandler(async (req, res) => {
  const ticketCode = verifyQrPayload(req.body?.payload); // 400 INVALID_QR لو مزوّر/تالف
  const ticket = await Ticket.findOne({ ticketCode });
  if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  // QR تبع حدث مش بتاعي → رفض مبكر (M4 هيعيد التحقق برضه)
  const event = await Event.findOne({ _id: ticket.eventId, organizerId: req.user._id });
  if (!event) throw new AppError(403, 'FORBIDDEN', 'Ticket does not belong to one of your events');
  res.json({
    ticketCode,
    ticketId: String(ticket._id),
    eventId: String(event._id),
    ticketStatus: ticket.status,
    eventStatus: event.status,
  });
}));
