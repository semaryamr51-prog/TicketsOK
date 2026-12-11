import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';

const derive = promisify(scrypt);
const PREFIX = 'scrypt-v1';
const OPTIONS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const STORED_HASH = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const LEGACY_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(Buffer.from(password, 'utf16le'), salt, 64, OPTIONS);
  return `${PREFIX}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const match = typeof storedHash === 'string' ? STORED_HASH.exec(storedHash) : null;
  if (match) {
    const key = await derive(Buffer.from(password, 'utf16le'), Buffer.from(match[1], 'hex'), 64, OPTIONS);
    return { valid: timingSafeEqual(key, Buffer.from(match[2], 'hex')), needsUpgrade: false, requiresRecovery: false };
  }
  if (typeof storedHash !== 'string' || !LEGACY_HASH.test(storedHash) || Number(storedHash.slice(4, 6)) < 4 || Number(storedHash.slice(4, 6)) > 31) {
    return { valid: false, needsUpgrade: false, requiresRecovery: false };
  }
  if (Buffer.byteLength(password, 'utf8') >= 72) {
    return { valid: false, needsUpgrade: false, requiresRecovery: true };
  }
  if (/[\ud800-\udfff]/u.test(password)) return { valid: false, needsUpgrade: false, requiresRecovery: false };
  let valid = false;
  try {
    valid = await bcrypt.compare(password, storedHash);
  } catch {
    return { valid: false, needsUpgrade: false, requiresRecovery: false };
  }
  return { valid, needsUpgrade: valid, requiresRecovery: false };
}
