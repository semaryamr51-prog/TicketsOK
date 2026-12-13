import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, fetchMyBookingsWithEvents } from './api.js';
import { formatDateTime, formatMoney, ticketStatusLabel } from './format.js';
import TicketQRSlot from './TicketQR.jsx';

export default function MyTickets({ onSessionExpired }) {
  const [status, setStatus] = useState('loading');
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);

    try {
      const items = await fetchMyBookingsWithEvents();
      setBookings(items);
      setStatus('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired?.();
        setError({ kind: 'auth', message: 'Your session expired. Please sign in again.' });
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ kind: 'forbidden', message: 'This account is not allowed to view tickets.' });
      } else {
        setError({ kind: 'failed', message: err.message || 'Could not load your tickets.' });
      }
      setStatus('error');
    }
  }, [onSessionExpired]);

  useEffect(() => {
    load();
  }, [load, reloadToken]);

  if (status === 'loading') {
    return (
      <section className="card wide">
        <h1>My Tickets</h1>
        <p className="muted">Loading your tickets...</p>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section className="card wide">
        <h1>My Tickets</h1>
        <p className="error" role="alert">{error.message}</p>
        {error.kind === 'failed' && (
          <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
            Try again
          </button>
        )}
        <a className="button-link secondary" href="#/bookings">Back to My Bookings</a>
      </section>
    );
  }

  const rows = [];
  bookings.forEach((booking) => {
    const tickets = Array.isArray(booking.tickets) ? booking.tickets : [];
    tickets.forEach((ticket, index) => {
      rows.push({ booking, ticket, index, count: tickets.length });
    });
  });

  if (rows.length === 0) {
    return (
      <section className="card wide">
        <div className="flex">
          <h1>My Tickets</h1>
          <button type="button" className="secondary" onClick={() => setReloadToken((value) => value + 1)}>
            Refresh
          </button>
        </div>
        <div className="placeholder">
          <h2>No tickets yet</h2>
          <p>Every ticket issued with a booking appears here with its own QR.</p>
        </div>
        <a className="button-link" href="#/bookings">Go to My Bookings</a>
      </section>
    );
  }

  return (
    <section className="card wide">
      <div className="flex">
        <h1>My Tickets</h1>
        <button type="button" className="secondary" onClick={() => setReloadToken((value) => value + 1)}>
          Refresh
        </button>
      </div>

      <ul className="ticket-list">
        {rows.map(({ booking, ticket, index, count }) => (
          <li key={`${booking.id}-${index}`} className="ticket-row">
            <div>
              <strong>{booking.event?.title || 'Event unavailable'}</strong>
              <p className="muted">
                {formatDateTime(booking.event?.startsAt)}
                {booking.event?.venue ? ` · ${booking.event.venue}` : ''}
              </p>
              <p className="muted">
                Ticket {index + 1} of {count} · {ticketStatusLabel(ticket.status)}
              </p>
              <p className="muted">
                {booking.ticketType?.name || 'Ticket type unavailable'} · {formatMoney(booking.totalPiasters)}
              </p>
              <a className="button-link" href={`#/bookings/${booking.id}`}>View booking</a>
            </div>
            <TicketQRSlot ticket={ticket} />
          </li>
        ))}
      </ul>
    </section>
  );
}
