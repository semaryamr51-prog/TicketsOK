import React from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime, formatMoney, ticketStatusLabel } from './format.js';
import { useBookings } from './useBookings.js';
import TicketQR from './TicketQR.jsx';
import './booking.css';

export default function MyTickets() {
  const { status, bookings, error, reload } = useBookings();
  const rows = bookings.flatMap((booking) => (Array.isArray(booking.tickets) ? booking.tickets : []).map((ticket, index, tickets) => ({ booking, ticket, index, count: tickets.length })));
  return (
    <section className="m4-booking card wide">
      <div className="flex"><h1>My Tickets</h1><button type="button" className="secondary" onClick={reload} disabled={status === 'loading'}>Refresh</button></div>
      {status === 'loading' && <p className="muted" role="status">Loading your tickets...</p>}
      {status === 'error' && <div className="error" role="alert">{error?.message || 'Could not load your tickets.'} <button type="button" onClick={reload}>Try again</button></div>}
      {status === 'ready' && rows.length === 0 && <div className="placeholder"><h2>No tickets yet</h2><p>Every ticket issued with a booking appears here with its own QR.</p></div>}
      {status === 'ready' && rows.length > 0 && (
        <ul className="ticket-list">
          {rows.map(({ booking, ticket, index, count }) => (
            <li key={ticket.id || ticket.ticketCode} className="ticket-row">
              <div>
                <strong>{booking.event?.title || 'Event unavailable'}</strong>
                <p className="muted">{formatDateTime(booking.event?.startsAt)}{booking.event?.venue ? ` · ${booking.event.venue}` : ''}</p>
                <p className="muted">Ticket {index + 1} of {count} · {ticketStatusLabel(ticket.status)}</p>
                <p className="muted">{booking.ticketType?.name || 'Ticket type unavailable'} · {formatMoney(booking.unitPricePiasters)}</p>
                <Link className="button-link" to={`/bookings/${encodeURIComponent(booking.id)}`}>View booking</Link>
              </div>
              <TicketQR ticket={ticket} booking={booking} />
            </li>
          ))}
        </ul>
      )}
      <Link className="button-link secondary" to="/bookings">Back to My Bookings</Link>
    </section>
  );
}
