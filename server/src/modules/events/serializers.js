export const serializeTicketType = (t) => ({
  id: String(t._id),
  eventId: String(t.eventId),
  name: t.name,
  pricePiasters: t.pricePiasters,
  capacity: t.capacity,
  soldCount: t.soldCount,
  available: Math.max(0, t.capacity - t.soldCount),
});

export const serializeEvent = (e, ticketTypes = []) => ({
  id: String(e._id),
  organizerId: String(e.organizerId),
  title: e.title,
  description: e.description,
  category: e.category,
  startsAt: e.startsAt.toISOString(),
  venue: e.venue,
  imageUrl: e.imageUrl,
  status: e.status,
  cancelledAt: e.cancelledAt ? e.cancelledAt.toISOString() : null,
  ticketTypes: ticketTypes.map(serializeTicketType),
});
