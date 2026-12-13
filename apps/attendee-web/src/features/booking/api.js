const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const TOKEN_KEY = 'tickets_ok_access_token';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function storedToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

async function request(path, options = {}, authRequest) {
  if (typeof authRequest === 'function') {
    return authRequest(path, options);
  }

  const token = storedToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Network error. Check that the API server is running.', 0, 'NETWORK_ERROR');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const code = data?.error?.code || `HTTP_${response.status}`;
    const message = data?.error?.message || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, code);
  }

  return data;
}

export async function fetchMyBookings(authRequest) {
  const data = await request('/api/bookings/my', {}, authRequest);
  return Array.isArray(data?.items) ? data.items : [];
}

export function fetchEvent(eventId, authRequest) {
  return request(`/api/events/${encodeURIComponent(eventId)}`, {}, authRequest);
}

export async function fetchMyBookingsWithEvents(authRequest) {
  const bookings = await fetchMyBookings(authRequest);
  const eventIds = [...new Set(bookings.map((booking) => booking.eventId).filter(Boolean))];
  const events = await Promise.all(
    eventIds.map((eventId) => fetchEvent(eventId, authRequest).catch(() => null))
  );
  const eventsById = new Map(events.filter(Boolean).map((event) => [event.id, event]));

  return bookings.map((booking) => {
    const event = eventsById.get(booking.eventId) || null;
    const ticketType = event?.ticketTypes?.find((type) => type.id === booking.ticketTypeId) || null;
    return { ...booking, event, ticketType };
  });
}

export function cancelBooking(bookingId, authRequest) {
  return request(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'PATCH' }, authRequest);
}
