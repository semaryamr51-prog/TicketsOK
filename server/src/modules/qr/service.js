import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../../config/env.js';
import { AppError } from '../../shared/errors.js';

// QR payload (العقد اللي لازم M1 يوثّقه):
//   TKOK1.<ticketCode>.<signature>
// - ticketCode: الكود العشوائي اللي M4 بيصدره (مش بيانات شخصية ومش ObjectId)
// - signature : base64url( HMAC-SHA256(qrKey, "TKOK1.<ticketCode>") )
// التوقيع بيمنع تزوير QR لكود تذكرة اتخمّن/اتسرّب شكله؛ وM4 لسه هو اللي بيقرر الاستخدام.
export const QR_VERSION = 'TKOK1';
const CODE_PATTERN = /^TK_[A-Za-z0-9_-]{10,128}$/;
const MAX_PAYLOAD_LENGTH = 300;

// المفتاح مشتق من QR_SECRET لو موجود، وإلا من JWT_SECRET (بدون تعديل env.js بتاع M1)
function deriveKey(secret) {
  const base = secret ?? process.env.QR_SECRET ?? config.jwtSecret;
  if (!base) throw new Error('QR signing secret is not configured (set JWT_SECRET or QR_SECRET)');
  return createHmac('sha256', base).update('tickets-ok:qr:v1').digest();
}

const sign = (ticketCode, key) =>
  createHmac('sha256', key).update(`${QR_VERSION}.${ticketCode}`).digest('base64url');

export function createQrPayload(ticketCode, { secret } = {}) {
  if (typeof ticketCode !== 'string' || !CODE_PATTERN.test(ticketCode)) {
    throw new AppError(400, 'INVALID_TICKET_CODE', 'Ticket code format is invalid');
  }
  return `${QR_VERSION}.${ticketCode}.${sign(ticketCode, deriveKey(secret))}`;
}

// بيرجع ticketCode لو التوقيع سليم، وإلا بيرمي 400 INVALID_QR (رسالة موحدة عشان ما نكشفش السبب)
export function verifyQrPayload(payload, { secret } = {}) {
  const invalid = () => new AppError(400, 'INVALID_QR', 'QR code is invalid');
  if (typeof payload !== 'string' || payload.length > MAX_PAYLOAD_LENGTH) throw invalid();
  const parts = payload.split('.');
  if (parts.length !== 3 || parts[0] !== QR_VERSION) throw invalid();
  const [, ticketCode, signature] = parts;
  if (!CODE_PATTERN.test(ticketCode)) throw invalid();
  const expected = Buffer.from(sign(ticketCode, deriveKey(secret)));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw invalid();
  return ticketCode;
}
