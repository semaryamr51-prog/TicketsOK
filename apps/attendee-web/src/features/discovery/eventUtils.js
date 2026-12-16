export function buildEventsPath({ search = '', category = 'all', date = '' } = {}) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (category && category !== 'all') params.set('category', category);
  if (date) params.set('date', date);
  return `/api/events${params.size ? `?${params}` : ''}`;
}

export function normalizeTicketType(raw = {}, eventStatus = 'published') {
  const pricePiasters = Number.isSafeInteger(raw.pricePiasters) && raw.pricePiasters >= 0 ? raw.pricePiasters : null;
  const capacityKnown = Number.isSafeInteger(raw.capacity) && raw.capacity >= 0;
  const soldKnown = Number.isSafeInteger(raw.soldCount) && raw.soldCount >= 0;
  const remaining = Number.isSafeInteger(raw.available) && raw.available >= 0
    ? raw.available
    : capacityKnown && soldKnown ? Math.max(0, raw.capacity - raw.soldCount) : null;
  return {
    ...raw,
    id: raw.id,
    name: raw.name || 'General',
    pricePiasters,
    remaining,
    purchasable: eventStatus === 'published' && Boolean(raw.id) && pricePiasters !== null && remaining !== null && remaining > 0,
  };
}

export function normalizeEvent(raw = {}) {
  const status = String(raw.status || '').toLowerCase();
  const tickets = (Array.isArray(raw.ticketTypes) ? raw.ticketTypes : []).map((ticket) => normalizeTicketType(ticket, status));
  const prices = tickets.filter((ticket) => ticket.purchasable).map((ticket) => ticket.pricePiasters);
  return { ...raw, status, tickets, fromPricePiasters: prices.length ? Math.min(...prices) : null };
}

export function extractEvents(data) {
  const items = Array.isArray(data) ? data : data?.items;
  return Array.isArray(items) ? items.map(normalizeEvent) : [];
}

export function extractEvent(data) {
  return normalizeEvent(data?.event ?? data ?? {});
}

export function formatDate(value) {
  if (!value) return 'Date TBA';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

export function formatPrice(pricePiasters) {
  if (!Number.isSafeInteger(pricePiasters) || pricePiasters < 0) return 'Price unavailable';
  return `${(pricePiasters / 100).toFixed(2)} EGP`;
}

export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.message || fallback;
}
