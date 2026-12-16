export const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';

const DATE_LOCALE = 'en-GB';
const MONEY_LOCALE = 'en-EG';

export function formatDateTime(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(DATE_LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatPrice(piasters) {
  if (!Number.isFinite(piasters)) return '-';
  if (piasters === 0) return 'Free';
  return `${(piasters / 100).toLocaleString(MONEY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
}

const pad = (n) => String(n).padStart(2, '0');

export function toLocalInput(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function egpToPiasters(text) {
  const clean = String(text ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function piastersToEgp(piasters) {
  return (piasters / 100).toFixed(2);
}

export const EVENT_STATUS = {
  published: { label: 'Published', tone: 'ok' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

export const BOOKING_STATUS = {
  confirmed: { label: 'Confirmed', tone: 'ok' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

export const TICKET_STATUS = {
  issued: { label: 'Not used', tone: 'neutral' },
  used: { label: 'Used', tone: 'ok' },
  void: { label: 'Void', tone: 'bad' },
};

export const statusOf = (table, key) => table[key] || { label: String(key || 'Unknown'), tone: 'neutral' };
