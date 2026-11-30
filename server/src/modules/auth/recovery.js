import { User } from '../../models/User.js';
import { AppError } from '../../shared/errors.js';
import { normalizeEmail, validateLogin, validatePassword } from '../../shared/validation.js';
import { hashPassword } from './passwords.js';

export async function recoverAccountPassword({ email, password }) {
  const issues = [...validateLogin({ email, password }), ...validatePassword(password)];
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid recovery credentials', issues);
  const user = await User.findOne({ email: normalizeEmail(email) }).select('+passwordHash');
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
  const passwordHash = await hashPassword(password);
  const result = await User.updateOne({ _id: user._id, passwordHash: user.passwordHash }, { $set: { passwordHash } });
  if (!result.matchedCount) throw new AppError(409, 'RECOVERY_CONFLICT', 'Account changed; verify identity again before retrying');
  return { id: String(user._id) };
}
