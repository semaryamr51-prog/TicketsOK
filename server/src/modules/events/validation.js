// تحقق من مدخلات M2 (الأحداث وأنواع التذاكر) — بيرجع { issues, value } وvalue فيه الحقول المسموحة بس
const OBJECT_ID = /^[a-f\d]{24}$/i;
export const isObjectId = (v) => typeof v === 'string' && OBJECT_ID.test(v);

export const EVENT_KEYS = ['title', 'description', 'category', 'startsAt', 'venue', 'imageUrl'];
export const TICKET_TYPE_KEYS = ['name', 'pricePiasters', 'capacity'];

const TEXT_LIMITS = { title: 140, description: 5000, category: 60, venue: 240 };
const MAX_PRICE_PIASTERS = 100_000_000;
const MAX_CAPACITY = 100_000;

function baseChecks(body, allowedKeys, partial) {
  const issues = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { issues: ['request body must be a JSON object'], ok: false };
  }
  const unknown = Object.keys(body).filter((k) => !allowedKeys.includes(k));
  if (unknown.length) issues.push(`unknown fields: ${unknown.join(', ')}`);
  if (partial && !Object.keys(body).some((k) => allowedKeys.includes(k))) {
    issues.push('at least one editable field is required');
  }
  return { issues, ok: true };
}

export function validateEventInput(body, { partial = false, now = new Date() } = {}) {
  const base = baseChecks(body, EVENT_KEYS, partial);
  const issues = base.issues;
  const value = {};
  if (!base.ok) return { issues, value };

  for (const key of EVENT_KEYS) {
    if (!(key in body)) {
      if (!partial) issues.push(`${key} is required`);
      continue;
    }
    const raw = body[key];
    if (typeof raw !== 'string' || !raw.trim()) {
      issues.push(`${key} must be a non-empty string`);
      continue;
    }
    const text = raw.trim();
    if (key in TEXT_LIMITS) {
      if (text.length > TEXT_LIMITS[key]) issues.push(`${key} must be at most ${TEXT_LIMITS[key]} characters`);
      else value[key] = text;
    } else if (key === 'startsAt') {
      const date = new Date(text);
      if (!/^\d{4}-\d{2}-\d{2}T/.test(text) || Number.isNaN(date.getTime())) issues.push('startsAt must be an ISO 8601 date-time');
      else if (date <= now) issues.push('startsAt must be in the future');
      else value.startsAt = date;
    } else if (key === 'imageUrl') {
      let url;
      try { url = new URL(text); } catch { url = null; }
      if (!url || !['http:', 'https:'].includes(url.protocol) || text.length > 2048) issues.push('imageUrl must be a valid http(s) URL');
      else value.imageUrl = text;
    }
  }
  return { issues, value };
}

export function validateTicketTypeInput(body, { partial = false } = {}) {
  const base = baseChecks(body, TICKET_TYPE_KEYS, partial);
  const issues = base.issues;
  const value = {};
  if (!base.ok) return { issues, value };

  for (const key of TICKET_TYPE_KEYS) {
    if (!(key in body)) {
      if (!partial) issues.push(`${key} is required`);
      continue;
    }
    const raw = body[key];
    if (key === 'name') {
      if (typeof raw !== 'string' || !raw.trim() || raw.trim().length > 80) issues.push('name must be 1-80 characters');
      else value.name = raw.trim();
    } else if (key === 'pricePiasters') {
      if (!Number.isSafeInteger(raw) || raw < 0 || raw > MAX_PRICE_PIASTERS) issues.push(`pricePiasters must be a whole number between 0 and ${MAX_PRICE_PIASTERS}`);
      else value.pricePiasters = raw;
    } else if (key === 'capacity') {
      if (!Number.isSafeInteger(raw) || raw < 1 || raw > MAX_CAPACITY) issues.push(`capacity must be a whole number between 1 and ${MAX_CAPACITY}`);
      else value.capacity = raw;
    }
  }
  return { issues, value };
}
