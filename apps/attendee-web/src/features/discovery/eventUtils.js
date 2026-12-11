export function normalizeEvent(raw = {}) {
  const tickets = raw.ticketTypes || raw.tickets || raw.ticketCategories || [];
  return {
    ...raw,
    id: raw.id ?? raw.eventId ?? raw._id,
    title: raw.title ?? raw.name ?? "Untitled event",
    description: raw.description ?? "",
    venue: raw.venue?.name ?? raw.venue ?? raw.location ?? "",
    city: raw.city ?? raw.venue?.city ?? "",
    category: raw.category ?? "",
    imageUrl: raw.imageUrl ?? raw.image ?? raw.coverImage ?? "",
    startsAt:
      raw.startsAt ?? raw.startDate ?? raw.date ?? raw.startTime ?? null,
    tickets: tickets.map((t) => ({
      ...t,
      id: t.id ?? t.ticketTypeId ?? t._id,
      name: t.name ?? t.title ?? "General",
      price: Number(t.price ?? t.unitPrice ?? 0),
      currency: t.currency ?? raw.currency ?? "USD",
      available:
        t.available ?? t.remaining ?? t.quantityAvailable ?? t.stock ?? null,
    })),
  };
}

export function extractEvents(data) {
  const list = Array.isArray(data)
    ? data
    : (data?.events ?? data?.items ?? data?.data ?? []);
  return list.map(normalizeEvent);
}

export function extractEvent(data) {
  return normalizeEvent(data?.event ?? data?.data ?? data);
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

export function formatPrice(amount, currency = "USD") {
  const n = Number(amount) || 0;
  if (n === 0) return "Free";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
    }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

export function errorMessage(
  err,
  fallback = "Something went wrong. Please try again.",
) {
  return (err && err.message) || fallback;
}
