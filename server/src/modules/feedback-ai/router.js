import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Event, Rating, Comment, Flag, Booking, Ticket } from '../../models/index.js';
import { authenticate, requireRole } from '../../shared/auth.js';
import { asyncHandler } from '../../shared/errors.js';
import { getFeedbackConfig } from './config.js';
import { createGroqSummarizer } from './ai-summary.js';
import { createRating, listRatings, createComment, listComments, createFlag, summarizeComments } from './service.js';

const settings = getFeedbackConfig();
const deps = {
  Event,
  Rating,
  Comment,
  Flag,
  Booking,
  Ticket,
  now: () => new Date(),
  noShowGraceHours: settings.noShowGraceHours,
  summarize: createGroqSummarizer(settings),
};
const summaryLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });

export const feedbackRouter = Router();

feedbackRouter.get('/events/:eventId/ratings', asyncHandler(async (req, res) => {
  res.json(await listRatings({ eventId: req.params.eventId }, deps));
}));

feedbackRouter.post('/events/:eventId/ratings', authenticate, requireRole('attendee'), asyncHandler(async (req, res) => {
  res.status(201).json(await createRating({ user: req.user, eventId: req.params.eventId, body: req.body }, deps));
}));

feedbackRouter.get('/events/:eventId/comments/summary', summaryLimiter, authenticate, requireRole('attendee'), asyncHandler(async (req, res) => {
  try {
    res.json(await summarizeComments({ eventId: req.params.eventId }, deps));
  } catch (error) {
    if (error?.code !== 'AI_SUMMARY_UNAVAILABLE') throw error;
    console.error('AI summary failed:', error.cause?.message || error.message);
    res.status(503).json({ error: { code: error.code, message: error.message } });
  }
}));

feedbackRouter.get('/events/:eventId/comments', asyncHandler(async (req, res) => {
  res.json(await listComments({ eventId: req.params.eventId }, deps));
}));

feedbackRouter.post('/events/:eventId/comments', authenticate, requireRole('attendee'), asyncHandler(async (req, res) => {
  res.status(201).json(await createComment({ user: req.user, eventId: req.params.eventId, body: req.body }, deps));
}));

feedbackRouter.post('/flags', authenticate, requireRole('organizer', 'attendee'), asyncHandler(async (req, res) => {
  res.status(201).json(await createFlag({ user: req.user, body: req.body }, deps));
}));
