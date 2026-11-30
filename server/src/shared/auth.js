import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { config } from '../config/env.js';
import { AppError, asyncHandler } from './errors.js';
import { isObjectId } from '../modules/events/validation.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const value = req.headers.authorization || '';
  const match = /^Bearer (.+)$/i.exec(value);
  if (!match) throw new AppError(401, 'UNAUTHENTICATED', 'Bearer token required');
  let payload;
  try { payload = jwt.verify(match[1], config.jwtSecret, { algorithms: ['HS256'] }); }
  catch { throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired token'); }
  if (!payload || typeof payload !== 'object' || !isObjectId(payload.sub)) throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token subject');
  const user = await User.findById(payload.sub).select('_id fullName email role');
  if (!user || user.role !== payload.role) throw new AppError(401, 'UNAUTHENTICATED', 'Account is no longer valid');
  req.user = user;
  next();
});
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new AppError(401, 'UNAUTHENTICATED', 'Sign in required'));
  if (!roles.includes(req.user.role)) return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions'));
  next();
};
