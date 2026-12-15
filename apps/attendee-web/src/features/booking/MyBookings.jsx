import React from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime, formatMoney, shortId } from './format.js';
import { useBookings } from './useBookings.js';
import './booking.css';

function BookingStatus({ booking }) {
  if (booking.status === 'cancelled') return <span className="badge badge-cancelled">Booking cancelled</span>;
  if (booking.event?.status === 'cancelled') return <span className="badge badge-event">Event cancelled</span>;
  if (booking.status === 'confirmed') return <span className="badge badge-confirmed">Confirmed</span>;
  return <span className="badge badge-event">Status unavailable</span>;
}

export default function MyBookings() {
  const { status, bookings, error, reload } = useBookings();
  return (
    <section className="m4-booking card wide">
      <div className="flex">
        <h1>My Bookings</h1>
        <button type="button" className="secondary" onClick={reload} disabled={status === 'loading'}>Refresh</button>
      </div>
      {status === 'loading' && <p className="muted" role="status">Loading your bookings...</p>}
      {status === 'error' && <div className="error" role="alert">{error?.message || 'Could not load your bookings.'} <button type="button" onClick={reload}>Try again</button></div>}
      {status === 'ready' && bookings.length === 0 && <div className="placeholder"><h2>No bookings yet</h2><p>When you book an event, it will appear here with its tickets.</p></div>}
      {status === 'ready' && bookings.length > 0 && (
        <ul className="booking-list">
          {bookings.map((booking) => (
            <li key={booking.id} className="booking-row">
              <div className="booking-main">
                <Link className="booking-title" to={`/bookings/${encodeURIComponent(booking.id)}`}>{booking.event?.title || 'Event unavailable'}</Link>
                <p className="muted">{formatDateTime(booking.event?.startsAt)}{booking.event?.venue ? ` · ${booking.event.venue}` : ''}</p>
                <p className="muted">{booking.ticketType?.name || 'Ticket type unavailable'} · {booking.quantity} {booking.quantity === 1 ? 'ticket' : 'tickets'} · Booking {shortId(booking.id)}</p>
              </div>
              <div className="booking-side">
                <BookingStatus booking={booking} />
                <strong>{formatMoney(booking.totalPiasters)}</strong>
                <Link className="button-link" to={`/bookings/${encodeURIComponent(booking.id)}`}>View details</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
