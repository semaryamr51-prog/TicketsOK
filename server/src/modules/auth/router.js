import { Router } from 'express';
import { hashPassword, verifyPassword } from './passwords.js';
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
  const passwordHash = await hashPassword(req.body.password);
  const user = await User.create({ fullName: req.body.fullName.trim(), email, passwordHash, role: req.body.role });
  res.status(201).json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
}));

authRouter.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const issues = validateLogin(req.body);
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid login', issues);
  const user = await User.findOne({ email: normalizeEmail(req.body.email) }).select('+passwordHash');
  const verification = user && await verifyPassword(req.body.password, user.passwordHash);
  const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect. Contact an authorized operator if password recovery is needed.');
  if (!verification?.valid) throw invalidCredentials();
  if (verification.needsUpgrade) {
    const passwordHash = await hashPassword(req.body.password);
    const result = await User.updateOne({ _id: user._id, passwordHash: user.passwordHash }, { $set: { passwordHash } });
    if (!result.matchedCount) {
      const current = await User.findById(user._id).select('+passwordHash');
      if (!current || !(await verifyPassword(req.body.password, current.passwordHash)).valid) throw invalidCredentials();
    }
  }
  res.json({ user: publicUser(user), accessToken: issueToken(user), tokenType: 'Bearer' });
}));

authRouter.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));
