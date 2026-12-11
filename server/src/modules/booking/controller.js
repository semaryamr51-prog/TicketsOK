
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';

import { Booking } from '../../models/Booking.js';
import { Event } from '../../models/Event.js';
import { Ticket } from '../../models/Ticket.js';
import { TicketType } from '../../models/TicketType.js';

import { AppError, asyncHandler } from '../../shared/errors.js';

// ==========================================
// EVENT FENCE
// ==========================================
// A booking or check-in must never commit on an event cancelled while the
// transaction was running. Writing the event row inside the transaction forces
// a write conflict against the organizer's conditional cancel.
async function fencePublishedEvent(event, session) {
  const { matchedCount } = await Event.updateOne(
    { _id: event._id, status: 'published' },
    { $set: { updatedAt: new Date() } },
    { session }
  );

  if (matchedCount !== 1) {
    throw new AppError(
      409,
      'EVENT_NOT_AVAILABLE',
      'Event is not available'
    );
  }
}

// ==========================================
// CREATE BOOKING
// ==========================================

export const createBooking = asyncHandler(async (req, res) => {
  const { eventId, ticketTypeId, quantity } = req.body;

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      // 1. Find the event.
      const event = await Event.findById(eventId).session(session);

      if (!event) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }

      await fencePublishedEvent(event, session);

      // 2. Claim inventory atomically.
      const ticketType = await TicketType.findOneAndUpdate(
        {
          _id: ticketTypeId,
          eventId: event._id,
          $expr: {
            $gte: [
              { $subtract: ['$capacity', '$soldCount'] },
              quantity
            ]
          }
        },
        {
          $inc: { soldCount: quantity }
        },
        {
          new: true,
          session
        }
      );

      if (!ticketType) {
        const exists = await TicketType.exists({
          _id: ticketTypeId,
          eventId: event._id
        }).session(session);

        if (!exists) {
          throw new AppError(
            404,
            'TICKET_TYPE_NOT_FOUND',
            'Ticket type not found for this event'
          );
        }

        throw new AppError(
          409,
          'INSUFFICIENT_INVENTORY',
          'Not enough tickets available'
        );
      }

      // 3. Calculate booking total.
      const totalPiasters = ticketType.pricePiasters * quantity;

      if (!Number.isSafeInteger(totalPiasters)) {
        throw new AppError(
          400,
          'INVALID_TOTAL',
          'Booking total is outside the supported range'
        );
      }

      // 4. Create the booking.
      const [booking] = await Booking.create(
        [{
          attendeeId: req.user._id,
          eventId: event._id,
          ticketTypeId: ticketType._id,
          quantity,
          unitPricePiasters: ticketType.pricePiasters,
          totalPiasters,
          status: 'confirmed',
          checkoutMethod: 'simulated'
        }],
        { session }
      );

      // 5. Generate one ticket per quantity.
      const ticketData = Array.from(
        { length: quantity },
        () => ({
          bookingId: booking._id,
          eventId: event._id,
          ticketTypeId: ticketType._id,
          ticketCode: randomBytes(24).toString('hex'),
          status: 'issued'
        })
      );

const tickets = await Ticket.insertMany(ticketData, { session });
      result = { booking, tickets };
    });
  } finally {
    await session.endSession();
  }

  res.status(201).json({
  id: String(result.booking._id),
  attendeeId: String(result.booking.attendeeId),
  eventId: String(result.booking.eventId),
  ticketTypeId: String(result.booking.ticketTypeId),
  quantity: result.booking.quantity,
  unitPricePiasters: result.booking.unitPricePiasters,
  totalPiasters: result.booking.totalPiasters,
  status: result.booking.status,
  checkoutMethod: result.booking.checkoutMethod,
  tickets: result.tickets.map((ticket) => ({
    id: String(ticket._id),
    bookingId: String(ticket.bookingId),
    ticketCode: ticket.ticketCode,
    status: ticket.status,
    checkedInAt: ticket.checkedInAt
  }))
});
});
// ==========================================
// GET MY BOOKINGS
// ==========================================

export const getMyBookings = asyncHandler(async (req, res) => {
  // 1. Find bookings belonging to the current attendee.
  const bookings = await Booking.find({
    attendeeId: req.user._id
  })
    .sort({ createdAt: -1 })
    .populate({ path: 'eventId', select: 'title startsAt venue status' })
    .populate({ path: 'ticketTypeId', select: 'name pricePiasters' })
    .lean();

  // 2. Get all booking IDs.
  const bookingIds = bookings.map((booking) => booking._id);

  // 3. Find tickets belonging to these bookings.
  const tickets = await Ticket.find({
    bookingId: { $in: bookingIds }
  }).lean();

  // 4. Group tickets by booking ID.
  const ticketsByBooking = new Map();

  for (const ticket of tickets) {
    const bookingId = String(ticket.bookingId);

    if (!ticketsByBooking.has(bookingId)) {
      ticketsByBooking.set(bookingId, []);
    }

    ticketsByBooking.get(bookingId).push({
      id: String(ticket._id),
      bookingId,
      ticketCode: ticket.ticketCode,
      status: ticket.status,
      checkedInAt: ticket.checkedInAt
    });
  }

  // 5. Build the response. eventId and ticketTypeId are populated above, so
  // read their _id and never String() the whole document.
  const items = bookings.map((booking) => {
    const event = booking.eventId;
    const ticketType = booking.ticketTypeId;

    return {
      id: String(booking._id),
      attendeeId: String(booking.attendeeId),
      eventId: String(event?._id || event),
      ticketTypeId: String(ticketType?._id || ticketType),
      quantity: booking.quantity,
      unitPricePiasters: booking.unitPricePiasters,
      totalPiasters: booking.totalPiasters,
      status: booking.status,
      cancelledAt: booking.cancelledAt,
      createdAt: booking.createdAt,
      checkoutMethod: booking.checkoutMethod,
      event: event && event._id
        ? {
            id: String(event._id),
            title: event.title,
            startsAt: event.startsAt,
            venue: event.venue,
            status: event.status
          }
        : null,
      ticketType: ticketType && ticketType._id
        ? {
            id: String(ticketType._id),
            name: ticketType.name
          }
        : null,
      tickets: ticketsByBooking.get(String(booking._id)) || []
    };
  });

  res.status(200).json({ items });
});

// ==========================================
// GET EVENT BOOKINGS (ORGANIZER)
// ==========================================

export const getEventBookings = asyncHandler(async (req, res) => {
  const { eventId } = req.params;

  // 1. Find the event.
  const event = await Event.findById(eventId).lean();

  if (!event) {
    throw new AppError(
      404,
      'EVENT_NOT_FOUND',
      'Event not found'
    );
  }

  // 2. Verify event ownership.
  if (String(event.organizerId) !== String(req.user._id)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You are not the organizer of this event'
    );
  }

  // 3. Find all bookings for this event.
  const bookings = await Booking.find({
    eventId: event._id
  })
    .sort({ createdAt: -1 })
    .populate({
      path: 'attendeeId',
      select: 'fullName email role'
    })
    .lean();

  // 4. Get all booking IDs.
  const bookingIds = bookings.map((booking) => booking._id);

  // 5. Find all tickets belonging to these bookings.
  const tickets = await Ticket.find({
    bookingId: { $in: bookingIds }
  }).lean();

  // 6. Group tickets by booking ID.
  const ticketsByBooking = new Map();

  for (const ticket of tickets) {
    const bookingId = String(ticket.bookingId);

    if (!ticketsByBooking.has(bookingId)) {
      ticketsByBooking.set(bookingId, []);
    }

    ticketsByBooking.get(bookingId).push({
      id: String(ticket._id),
      bookingId,
      ticketCode: ticket.ticketCode,
      status: ticket.status,
      checkedInAt: ticket.checkedInAt
    });
  }

  // 7. Build the response.
  const items = bookings.map((booking) => ({
    id: String(booking._id),
    attendeeId: String(booking.attendeeId?._id || booking.attendeeId),
    eventId: String(booking.eventId),
    ticketTypeId: String(booking.ticketTypeId),
    quantity: booking.quantity,
    unitPricePiasters: booking.unitPricePiasters,
    totalPiasters: booking.totalPiasters,
    status: booking.status,
    checkoutMethod: booking.checkoutMethod,

    attendee: booking.attendeeId
      ? {
          id: String(booking.attendeeId._id),
          fullName: booking.attendeeId.fullName,
          email: booking.attendeeId.email,
          role: booking.attendeeId.role
        }
      : null,

    tickets: ticketsByBooking.get(String(booking._id)) || []
  }));

  res.status(200).json({ items });
});
// ==========================================
// CANCEL BOOKING
// ==========================================

export const cancelBooking = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      // 1. Find the booking owned by the current attendee.
      const booking = await Booking.findOne({
        _id: req.params.bookingId,
        attendeeId: req.user._id
      }).session(session);

      if (!booking) {
        throw new AppError(
          404,
          'BOOKING_NOT_FOUND',
          'Booking not found'
        );
      }

      if (booking.status !== 'confirmed') {
        throw new AppError(
          409,
          'BOOKING_NOT_CANCELLABLE',
          'Booking is not confirmed'
        );
      }

      // 2. Check event cancellation and start time.
      const event = await Event.findById(booking.eventId).session(session);

      if (!event) {
        throw new AppError(
          404,
          'EVENT_NOT_FOUND',
          'Event not found'
        );
      }

      if (
        event.status !== 'cancelled' &&
        event.startsAt <= new Date()
      ) {
        throw new AppError(
          409,
          'EVENT_ALREADY_STARTED',
          'Booking cannot be cancelled after the event starts'
        );
      }

      // 3. Change booking status.
      const updatedBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          attendeeId: req.user._id,
          status: 'confirmed'
        },
        {
          $set: {
            status: 'cancelled',
            cancelledAt: new Date()
          }
        },
        {
          new: true,
          session
        }
      );

      if (!updatedBooking) {
        throw new AppError(
          409,
          'BOOKING_NOT_CANCELLABLE',
          'Booking is no longer cancellable'
        );
      }

      // 4. Invalidate all issued tickets.
      const ticketUpdate = await Ticket.updateMany(
        {
          bookingId: booking._id,
          status: 'issued'
        },
        {
          $set: { status: 'void' }
        },
        { session }
      );

      if (ticketUpdate.modifiedCount !== booking.quantity) {
        throw new AppError(
          409,
          'TICKETS_NOT_CANCELLABLE',
          'One or more tickets are already used or invalid'
        );
      }

      // 5. Restore inventory exactly once.
      const inventoryUpdate = await TicketType.updateOne(
        {
          _id: booking.ticketTypeId,
          eventId: booking.eventId,
          soldCount: { $gte: booking.quantity }
        },
        {
          $inc: { soldCount: -booking.quantity }
        },
        { session }
      );

      if (inventoryUpdate.modifiedCount !== 1) {
        throw new AppError(
          409,
          'INVENTORY_UPDATE_FAILED',
          'Could not restore ticket inventory'
        );
      }

      result = updatedBooking;
    });
  } finally {
    await session.endSession();
  }

  res.status(200).json({
    id: String(result._id),
    attendeeId: String(result.attendeeId),
    eventId: String(result.eventId),
    ticketTypeId: String(result.ticketTypeId),
    quantity: result.quantity,
    unitPricePiasters: result.unitPricePiasters,
    totalPiasters: result.totalPiasters,
    status: result.status,
    cancelledAt: result.cancelledAt,
    checkoutMethod: result.checkoutMethod
  });
});

// ==========================================
// CHECK IN TICKET
// ==========================================

export const checkInTicket = asyncHandler(async (req, res) => {
  const { ticketCode } = req.body;

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      // 1. Find ticket using its unique code.
      const ticket = await Ticket.findOne({
        ticketCode
      }).session(session);

      if (!ticket) {
        throw new AppError(
          404,
          'TICKET_NOT_FOUND',
          'Ticket not found'
        );
      }

      // 2. Find the associated confirmed booking.
      const booking = await Booking.findOne({
        _id: ticket.bookingId,
        eventId: ticket.eventId,
        ticketTypeId: ticket.ticketTypeId
      }).session(session);

      if (!booking || booking.status !== 'confirmed') {
        throw new AppError(
          409,
          'BOOKING_NOT_ELIGIBLE',
          'Ticket does not belong to a confirmed booking'
        );
      }

      // 3. Find the event and verify organizer ownership.
      const event = await Event.findById(ticket.eventId).session(session);

      if (!event) {
        throw new AppError(
          404,
          'EVENT_NOT_FOUND',
          'Event not found'
        );
      }

      if (!event.organizerId.equals(req.user._id)) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'You are not the organizer of this event'
        );
      }

      await fencePublishedEvent(event, session);

      // 4. Atomically change ticket from issued to used.
      const checkedInAt = new Date();

      const updatedTicket = await Ticket.findOneAndUpdate(
        {
          _id: ticket._id,
          status: 'issued'
        },
        {
          $set: {
            status: 'used',
            checkedInAt
          }
        },
        {
          new: true,
          session
        }
      );

      if (!updatedTicket) {
        throw new AppError(
          409,
          'TICKET_ALREADY_USED',
          'Ticket has already been used or is invalid'
        );
      }

      result = updatedTicket;
    });
  } finally {
    await session.endSession();
  }

  res.status(200).json({
    id: String(result._id),
    bookingId: String(result.bookingId),
    ticketCode: result.ticketCode,
    status: result.status,
    checkedInAt: result.checkedInAt
  });
});
