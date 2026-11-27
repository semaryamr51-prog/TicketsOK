import { Event, TicketType } from "../../models/index.js";

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toTicketTypeDto(ticketType) {
  return {
    id: String(ticketType._id),
    eventId: String(ticketType.eventId),
    name: ticketType.name,
    pricePiasters: ticketType.pricePiasters,
    capacity: ticketType.capacity,
    soldCount: ticketType.soldCount,
    // Advisory only: M4 rechecks real stock at checkout.
    available: Math.max(0, ticketType.capacity - ticketType.soldCount),
  };
}

function toEventDto(event, ticketTypes) {
  return {
    id: String(event._id),
    organizerId: String(event.organizerId),
    title: event.title,
    description: event.description,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    venue: event.venue,
    imageUrl: event.imageUrl,
    status: event.status,
    cancelledAt: event.cancelledAt ? event.cancelledAt.toISOString() : null,
    ticketTypes: ticketTypes.map(toTicketTypeDto),
  };
}

// One query for all ticket types of the given events, grouped by event id.
async function loadTicketTypesByEvent(eventIds) {
  const ticketTypes = await TicketType.find({ eventId: { $in: eventIds } })
    .sort({ pricePiasters: 1, name: 1 })
    .lean();
  const grouped = new Map();
  for (const ticketType of ticketTypes) {
    const key = String(ticketType.eventId);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(ticketType);
  }
  return grouped;
}

export async function listEvents({ search, category, dateRange } = {}) {
  const query = {};
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    query.$or = [{ title: pattern }, { description: pattern }];
  }
  if (category) {
    query.category = new RegExp(`^${escapeRegex(category)}$`, "i");
  }
  if (dateRange) {
    query.startsAt = { $gte: dateRange.start, $lt: dateRange.end };
  }

  const events = await Event.find(query).sort({ startsAt: 1, _id: 1 }).lean();
  const ticketTypesByEvent = await loadTicketTypesByEvent(
    events.map((e) => e._id),
  );
  return events.map((event) =>
    toEventDto(event, ticketTypesByEvent.get(String(event._id)) || []),
  );
}

// Returns null when the event does not exist.
export async function getEventById(eventId) {
  const event = await Event.findById(eventId).lean();
  if (!event) return null;
  const ticketTypesByEvent = await loadTicketTypesByEvent([event._id]);
  return toEventDto(event, ticketTypesByEvent.get(String(event._id)) || []);
}
