export function buildEventsPath({ search, category, date } = {}) {
  const params = new URLSearchParams();
  const text = typeof search === "string" ? search.trim() : "";
  if (text) params.set("search", text);
  const cat = typeof category === "string" ? category.trim() : "";
  if (cat && cat.toLowerCase() !== "all") params.set("category", cat);
  const day = typeof date === "string" ? date.trim() : "";
  if (day) params.set("date", day);
  const query = params.toString();
  return query ? `/api/events?${query}` : "/api/events";
}

function toCount(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeTicketType(raw = {}) {
  const pricePiasters = toCount(raw.pricePiasters);
  const capacity = toCount(raw.capacity);
  const soldCount = toCount(raw.soldCount);
  const remaining =
    capacity !== null && soldCount !== null
      ? Math.max(0, capacity - soldCount)
      : toCount(raw.available);
  return {
    ...raw,
    id: raw.id ?? raw.ticketTypeId ?? raw._id,
    name: raw.name ?? "General",
    pricePiasters,
    capacity,
    soldCount,
    remaining,
    purchasable: pricePiasters !== null && remaining !== null && remaining > 0,
  };
}

export function normalizeEvent(raw = {}) {
  const tickets = (raw.ticketTypes || raw.tickets || []).map(normalizeTicketType);
  const prices = tickets
    .map((t) => t.pricePiasters)
    .filter((p) => p !== null);
  return {
    ...raw,
    id: raw.id ?? raw.eventId ?? raw._id,
    title: raw.title ?? "Untitled event",
    description: raw.description ?? "",
    venue: raw.venue ?? "",
    category: raw.category ?? "",
    imageUrl: raw.imageUrl ?? "",
    startsAt: raw.startsAt ?? null,
    tickets,
    fromPricePiasters: prices.length ? Math.min(...prices) : null,
  };
}

export function extractEvents(data) {
  const list = Array.isArray(data) ? data : (data?.items ?? data?.events ?? []);
  return list.map(normalizeEvent);
}

export function extractEvent(data) {
  return normalizeEvent(data?.event ?? data);
}

export function formatDate(value) {
  if (!value) return "Date TBA";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatPrice(pricePiasters) {
  if (pricePiasters === null || pricePiasters === undefined || pricePiasters === "") return "Price unavailable";
  const n = Number(pricePiasters);
  if (!Number.isFinite(n)) return "Price unavailable";
  return `${(n / 100).toFixed(2)} EGP`;
}

export function errorMessage(
  err,
  fallback = "Something went wrong. Please try again.",
) {
  return (err && err.message) || fallback;
}
