export function formatMoney(piasters) {
  if (typeof piasters !== 'number' || !Number.isFinite(piasters)) return '—';
  return `${(piasters / 100).toLocaleString('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} EGP`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function shortId(id) {
  if (typeof id !== 'string' || id.length === 0) return '—';
  return id.slice(-8);
}

const TICKET_STATUS_LABEL = {
  issued: 'Not used yet',
  used: 'Checked in',
  void: 'Invalid (cancelled)',
};

export function ticketStatusLabel(status) {
  return TICKET_STATUS_LABEL[status] || 'Unavailable data';
}

export function isCancellable(booking, now = new Date()) {
  if (!booking || booking.status !== 'confirmed' || !Number.isInteger(booking.quantity) || booking.quantity < 1) return false;
  const tickets = Array.isArray(booking.tickets) ? booking.tickets : [];
  if (tickets.length !== booking.quantity || !tickets.every((ticket) => ticket.status === 'issued' && !ticket.checkedInAt)) return false;
  const event = booking.event;
  if (!event) return false;
  if (event.status === 'cancelled') return true;
  if (event.status !== 'published' || !event.startsAt) return false;
  const startsAt = new Date(event.startsAt);
  return !Number.isNaN(startsAt.getTime()) && startsAt.getTime() > now.getTime();
}
