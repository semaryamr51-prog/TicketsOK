import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, fetchMyBookings } from './api.js';
import { formatDateTime, formatMoney, shortId } from './format.js';

function BookingStatus({ booking }) {
  if (booking.status === 'cancelled') {
    return <span className="badge badge-cancelled">Booking cancelled</span>;
  }
  if (booking.event?.status === 'cancelled') {
    return <span className="badge badge-event">Event cancelled</span>;
  }
  return <span className="badge badge-confirmed">Confirmed</span>;
}

export default function MyBookings({ onSessionExpired }) {
  const [status, setStatus] = useState('loading');
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);

    try {
      const items = await fetchMyBookings();
      setBookings(items);
      setStatus('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired?.();
        setError({ kind: 'auth', message: 'Your session expired. Please sign in again.' });
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ kind: 'forbidden', message: 'This account is not allowed to view attendee bookings.' });
      } else {
        setError({ kind: 'failed', message: err.message || 'Could not load your bookings.' });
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
        <h1>My Bookings</h1>
        <p className="muted">Loading your bookings...</p>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section className="card wide">
        <h1>My Bookings</h1>
        <p className="error" role="alert">{error.message}</p>
        {error.kind === 'failed' && (
          <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
            Try again
          </button>
        )}
      </section>
    );
  }

  if (bookings.length === 0) {
    return (
      <section className="card wide">
        <div className="flex">
          <h1>My Bookings</h1>
          <button type="button" className="secondary" onClick={() => setReloadToken((value) => value + 1)}>
            Refresh
          </button>
        </div>
        <div className="placeholder">
          <h2>No bookings yet</h2>
          <p>When you book an event, it will appear here with its tickets.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="card wide">
      <div className="flex">
        <h1>My Bookings</h1>
        <button type="button" className="secondary" onClick={() => setReloadToken((value) => value + 1)}>
          Refresh
        </button>
      </div>

      <ul className="booking-list">
        {bookings.map((booking) => (
          <li key={booking.id} className="booking-row">
            <div className="booking-main">
              <Link className="booking-title" to={`/bookings/${booking.id}`}>
                {booking.event?.title || 'Event unavailable'}
              </Link>
              <p className="muted">
                {formatDateTime(booking.event?.startsAt)}
                {booking.event?.venue ? ` · ${booking.event.venue}` : ''}
              </p>
              <p className="muted">
                {booking.ticketType?.name || 'Ticket type unavailable'} · {booking.quantity}{' '}
                {booking.quantity === 1 ? 'ticket' : 'tickets'} · Booking {shortId(booking.id)}
              </p>
            </div>
            <div className="booking-side">
              <BookingStatus booking={booking} />
              <strong>{formatMoney(booking.totalPiasters)}</strong>
              <Link className="button-link" to={`/bookings/${booking.id}`}>
                View details
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}