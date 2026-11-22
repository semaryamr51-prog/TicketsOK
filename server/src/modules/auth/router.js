import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { User } from '../../models/User.js';
import { authenticate } from '../../shared/auth.js';
import { AppError, asyncHandler } from '../../shared/errors.js';
import { normalizeEmail, validateRegistration, validateLogin } from '../../shared/validation.js';
import { config } from '../../config/env.js';

export const authRouter = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });
const publicUser = (user) => ({ id: String(user._id), fullName: user.fullName, email: user.email, role: user.role });
const issueToken = (user) => jwt.sign({ role: user.role }, config.jwtSecret, {
  subject: String(user._id), expiresIn: config.jwtExpiresIn, algorithm: 'HS256',
});

authRouter.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const issues = validateRegistration(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid registration', issues);
  const email = normalizeEmail(req.body.email);
  if (await User.exists({ email })) throw new AppError(409, 'EMAIL_TAKEN', 'Email already registered');
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({ fullName: req.body.fullName.trim(), email, passwordHash, role: req.body.role });
  res.status(201).json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
}));

authRouter.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const issues = validateLogin(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid login', issues);
  const user = await User.findOne({ email: normalizeEmail(req.body.email) }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  res.json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
}));

authRouter.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
