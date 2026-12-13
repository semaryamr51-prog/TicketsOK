import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Booking, Event, Ticket, TicketType, User } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { createQrPayload, verifyQrPayload, QR_VERSION } from './service.js';

export const qrRouter = Router();
const scanLimiter = rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false });

qrRouter.get('/qr/tickets/:ticketCode', authenticate, requireRole('attendee'), asyncHandler(async (req, res) => {
  const ticket = await Ticket.findOne({ ticketCode: String(req.params.ticketCode) });
  const booking = ticket ? await Booking.findById(ticket.bookingId) : null;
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

qrRouter.post('/qr/resolve', authenticate, scanLimiter, requireRole('organizer'), asyncHandler(async (req, res) => {
  const ticketCode = verifyQrPayload(req.body?.payload);
  const ticket = await Ticket.findOne({ ticketCode });
  if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  const event = await Event.findOne({ _id: ticket.eventId, organizerId: req.user._id });
  if (!event) throw new AppError(403, 'FORBIDDEN', 'Ticket does not belong to one of your events');
  const booking = await Booking.findById(ticket.bookingId);
  const attendee = booking ? await User.findById(booking.attendeeId) : null;
  const ticketType = await TicketType.findById(ticket.ticketTypeId);
  res.json({
    ticketCode,
    ticketId: String(ticket._id),
    eventId: String(event._id),
    ticketStatus: ticket.status,
    eventStatus: event.status,
    attendeeName: attendee?.fullName || '',
    ticketTypeName: ticketType?.name || '',
  });
}));
