import React, { useMemo, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { Alert, EmptyState, ErrorAlert, Loading, StatusBadge } from '../../components/ui.jsx';
import { checkInErrorMessage } from '../../lib/errors.js';
import { BOOKING_STATUS, EVENT_STATUS, TICKET_STATUS, formatDateTime, formatPrice, statusOf } from '../../lib/format.js';
import { useLoad, useOrganizerEvent } from '../../lib/useLoad.js';
import FlagAttendeeSlot from '../flagging/FlagAttendeeSlot.jsx';

function TicketRow({ ticket, canCheckIn, pending, feedback, onCheckIn }) {
  const state = statusOf(TICKET_STATUS, ticket.status);
  const eligible = canCheckIn && ticket.status === 'issued';
  return (
    <li className="org-ticket">
      <div className="org-ticket-main">
        <code className="org-code" title={ticket.ticketCode}>{ticket.ticketCode.slice(0, 8)}...{ticket.ticketCode.slice(-6)}</code>
        <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
        {ticket.checkedInAt && <span className="org-meta">Checked in {formatDateTime(ticket.checkedInAt)}</span>}
      </div>
      <div className="org-ticket-action">
        {eligible && (
          <button type="button" className="org-btn org-btn-primary org-btn-small" disabled={pending} onClick={() => onCheckIn(ticket)}>
            {pending ? 'Checking in...' : 'Mark as Used'}
          </button>
        )}
      </div>
      {feedback && (
        <p className={`org-inline-${feedback.kind}`} role={feedback.kind === 'error' || feedback.kind === 'warning' ? 'alert' : 'status'}>{feedback.text}</p>
      )}
    </li>
  );
}

function BookingCard({ booking, typeName, event, pendingCodes, feedback, onCheckIn }) {
  const state = statusOf(BOOKING_STATUS, booking.status);
  const canCheckIn = booking.status === 'confirmed' && event.status === 'published';
  const used = booking.tickets.filter((ticket) => ticket.status === 'used').length;
  return (
    <li className="org-card org-booking">
      <div className="org-card-head">
        <div>
          <h4>{booking.attendee?.fullName || 'Unknown attendee'}</h4>
          <p className="org-meta">{booking.attendee?.email || ''}</p>
        </div>
        <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
      </div>
      <p className="org-meta">
        {typeName} &middot; {booking.quantity} ticket{booking.quantity === 1 ? '' : 's'} &middot; {formatPrice(booking.totalPiasters)} &middot; {used} of {booking.tickets.length} used
      </p>
      <p className="org-meta org-booking-id">Booking <code>{booking.id}</code></p>
      {booking.tickets.length === 0 ? (
        <p className="org-muted">No tickets were issued for this booking.</p>
      ) : (
        <ul className="org-tickets">
          {booking.tickets.map((ticket) => (
            <TicketRow
              key={ticket.id}
              ticket={ticket}
              canCheckIn={canCheckIn}
              pending={pendingCodes.has(ticket.ticketCode)}
              feedback={feedback[ticket.ticketCode]}
              onCheckIn={onCheckIn}
            />
          ))}
        </ul>
      )}
      {booking.status === 'confirmed' && (
        <FlagAttendeeSlot
          eventId={booking.eventId}
          bookingId={booking.id}
          attendeeId={booking.attendeeId}
          attendeeName={booking.attendee?.fullName || ''}
          eventStartsAt={event.startsAt}
        />
      )}
    </li>
  );
}

export default function EventBookings({ eventId }) {
  const { request } = useAuth();
  const eventState = useOrganizerEvent(eventId);
  const event = eventState.event;
  const bookingsState = useLoad(() => request(`/api/organizer/events/${eventId}/bookings`), [request, eventId]);
  const [query, setQuery] = useState('');
  const [pendingCodes, setPendingCodes] = useState(() => new Set());
  const [feedback, setFeedback] = useState({});
  const [overrides, setOverrides] = useState({});

  const typeNames = useMemo(() => new Map((event?.ticketTypes || []).map((type) => [type.id, type.name])), [event]);
  const bookings = useMemo(() => (bookingsState.data?.items || []).map((booking) => ({
    ...booking,
    tickets: (booking.tickets || []).map((ticket) => ({ ...ticket, ...(overrides[ticket.ticketCode] || {}) })),
  })), [bookingsState.data, overrides]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return bookings;
    return bookings.filter((booking) => [booking.attendee?.fullName, booking.attendee?.email, booking.id, ...booking.tickets.map((ticket) => ticket.ticketCode)]
      .some((value) => String(value || '').toLowerCase().includes(needle)));
  }, [bookings, query]);

  const counts = useMemo(() => {
    const tickets = bookings.filter((booking) => booking.status === 'confirmed').flatMap((booking) => booking.tickets);
    return { bookings: bookings.length, tickets: tickets.length, used: tickets.filter((ticket) => ticket.status === 'used').length };
  }, [bookings]);

  async function checkIn(ticket) {
    const code = ticket.ticketCode;
    if (pendingCodes.has(code)) return;
    setPendingCodes((current) => new Set(current).add(code));
    setFeedback((current) => ({ ...current, [code]: undefined }));
    try {
      const result = await request('/api/tickets/check-in', { method: 'POST', body: { ticketCode: code } });
      setOverrides((current) => ({ ...current, [code]: { status: result.status, checkedInAt: result.checkedInAt } }));
      setFeedback((current) => ({ ...current, [code]: { kind: 'success', text: 'Checked in. This ticket is now marked as used.' } }));
    } catch (error) {
      setFeedback((current) => ({ ...current, [code]: { kind: error.code === 'TICKET_ALREADY_USED' ? 'warning' : 'error', text: checkInErrorMessage(error) } }));
      if (error.status === 409) {
        bookingsState.reload();
        eventState.reload();
      }
    } finally {
      setPendingCodes((current) => {
        const next = new Set(current);
        next.delete(code);
        return next;
      });
    }
  }

  function refresh() {
    setOverrides({});
    setFeedback({});
    bookingsState.reload();
    eventState.reload();
  }

  if (eventState.status === 'loading' && !event) return <Loading label="Loading event..." />;
  if (!event) {
    return eventState.status === 'error'
      ? <div><ErrorAlert error={eventState.error} title="Could not load the event" /><button type="button" className="org-btn org-btn-secondary" onClick={eventState.reload}>Try again</button></div>
      : <Alert kind="error">Event not found, or it does not belong to your account. <a href="#/events">Back to my events</a></Alert>;
  }

  const eventBadge = statusOf(EVENT_STATUS, event.status);

  return (
    <section>
      <p className="org-back"><a href={`#/events/${event.id}`}>&larr; {event.title}</a></p>
      <div className="org-section-head">
        <div>
          <h2>Bookings and check-in</h2>
          <p className="org-muted">{event.title} &middot; {formatDateTime(event.startsAt)} &middot; <StatusBadge tone={eventBadge.tone}>{eventBadge.label}</StatusBadge></p>
        </div>
        <div className="org-actions">
          <a className="org-btn org-btn-secondary" href="#/scan">Scan QR codes</a>
          <button type="button" className="org-btn org-btn-secondary" onClick={refresh} disabled={bookingsState.status === 'loading'}>Refresh</button>
        </div>
      </div>

      {event.status === 'cancelled' && <Alert kind="warning">This event is cancelled, so check-in is closed. Bookings are shown for your records.</Alert>}

      <dl className="org-stats org-stats-wide">
        <div><dt>Bookings</dt><dd>{counts.bookings}</dd></div>
        <div><dt>Tickets issued</dt><dd>{counts.tickets}</dd></div>
        <div><dt>Checked in</dt><dd>{counts.used}</dd></div>
      </dl>

      <div className="org-toolbar">
        <label htmlFor="org-search">Search</label>
        <input id="org-search" className="org-input org-input-inline org-input-grow" type="search" placeholder="Attendee name, email, booking or ticket code" value={query} onChange={(input) => setQuery(input.target.value)} />
      </div>

      {bookingsState.status === 'error' && (
        <div>
          <ErrorAlert error={bookingsState.error} title="Could not load bookings" />
          <button type="button" className="org-btn org-btn-secondary" onClick={bookingsState.reload}>Try again</button>
        </div>
      )}
      {bookingsState.status === 'loading' && !bookingsState.data && <Loading label="Loading bookings..." />}
      {bookingsState.data && bookings.length === 0 && <EmptyState title="No bookings yet">Bookings appear here as soon as attendees check out.</EmptyState>}
      {bookingsState.data && bookings.length > 0 && filtered.length === 0 && <EmptyState title="Nothing matches your search" />}
      {filtered.length > 0 && (
        <ul className="org-list">
          {filtered.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              event={event}
              typeName={typeNames.get(booking.ticketTypeId) || 'Ticket'}
              pendingCodes={pendingCodes}
              feedback={feedback}
              onCheckIn={checkIn}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
