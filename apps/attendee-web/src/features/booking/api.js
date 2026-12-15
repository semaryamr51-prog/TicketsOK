function authenticatedRequest(request) {
  if (typeof request !== 'function') throw new TypeError('An authenticated request client is required.');
  return request;
}

export async function fetchMyBookings(request, { signal } = {}) {
  const data = await authenticatedRequest(request)('/api/bookings/my', { signal });
  return Array.isArray(data?.items) ? data.items : [];
}

export function fetchEvent(eventId, request, { signal } = {}) {
  return authenticatedRequest(request)(`/api/events/${encodeURIComponent(eventId)}`, { signal });
}

export async function fetchMyBookingsWithEvents(request, { signal } = {}) {
  const bookings = await fetchMyBookings(request, { signal });
  const eventIds = [...new Set(bookings.map((booking) => booking.eventId).filter(Boolean))];
  const events = await Promise.all(eventIds.map(async (eventId) => {
    try {
      return await fetchEvent(eventId, request, { signal });
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError' || error?.status === 401 || error?.status === 403) throw error;
      return null;
    }
  }));
  const eventsById = new Map(events.filter((event) => event?.id).map((event) => [event.id, event]));
  return bookings.map((booking) => {
    const event = eventsById.get(booking.eventId) || null;
    const types = Array.isArray(event?.ticketTypes) ? event.ticketTypes : [];
    const ticketType = types.find((type) => type.id === booking.ticketTypeId) || null;
    return { ...booking, event, ticketType };
  });
}

export function cancelBooking(bookingId, request) {
  return authenticatedRequest(request)(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'PATCH' });
}
