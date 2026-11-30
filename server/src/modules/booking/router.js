
import { Router } from 'express';

import {
  createBooking,
  getMyBookings,
  getEventBookings,
  cancelBooking,
  checkInTicket
} from './controller.js';

import {
  validateBookingInput,
  validateCheckInInput
} from './validation.js';

import { authenticate, requireRole } from '../../shared/auth.js';
import { AppError } from '../../shared/errors.js';

export const bookingRouter = Router();

// ==========================================
// VALIDATE CREATE BOOKING
// ==========================================

const validateCreateBooking = (req, res, next) => {
  const issues = validateBookingInput(req.body);

  if (issues.length > 0) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid booking data',
        issues
      )
    );
  }

  next();
};

// ==========================================
// VALIDATE BOOKING ID
// ==========================================

const validateBookingId = (req, res, next) => {
  const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

  if (!OBJECT_ID_REGEX.test(req.params.bookingId)) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid booking ID'
      )
    );
  }

  next();
};

// ==========================================
// VALIDATE EVENT ID
// ==========================================

const validateEventId = (req, res, next) => {
  const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

  if (!OBJECT_ID_REGEX.test(req.params.eventId)) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid event ID'
      )
    );
  }

  next();
};

// ==========================================
// VALIDATE CHECK-IN
// ==========================================

const validateCheckIn = (req, res, next) => {
  const issues = validateCheckInInput(req.body);

  if (issues.length > 0) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid check-in data',
        issues
      )
    );
  }

  next();
};

// ==========================================
// CREATE BOOKING
// ==========================================

bookingRouter.post(
  '/bookings',
  authenticate,
  requireRole('attendee'),
  validateCreateBooking,
  createBooking
);

// ==========================================
// GET MY BOOKINGS
// ==========================================

bookingRouter.get(
  '/bookings/my',
  authenticate,
  requireRole('attendee'),
  getMyBookings
);

// ==========================================
// CANCEL BOOKING
// ==========================================

bookingRouter.patch(
  '/bookings/:bookingId/cancel',
  authenticate,
  requireRole('attendee'),
  validateBookingId,
  cancelBooking
);

// ==========================================
// CHECK IN TICKET
// ==========================================

bookingRouter.post(
  '/tickets/check-in',
  authenticate,
  requireRole('organizer'),
  validateCheckIn,
  checkInTicket
);

// ==========================================
// GET EVENT BOOKINGS (ORGANIZER)
// ==========================================

bookingRouter.get(
  '/organizer/events/:eventId/bookings',
  authenticate,
  requireRole('organizer'),
  validateEventId,
  getEventBookings
);
