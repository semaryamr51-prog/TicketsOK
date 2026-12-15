import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../../shared/auth.jsx';
import { cancelBooking } from './api.js';
import { formatDateTime, formatMoney, isCancellable, ticketStatusLabel } from './format.js';
import { useBookings } from './useBookings.js';
import TicketQR from './TicketQR.jsx';
import './booking.css';

export default function BookingDetail() {
  const { bookingId } = useParams();
  const { request } = useAuth();
  const { status, bookings, error, reload } = useBookings(bookingId);
  const booking = bookings.find((item) => item.id === bookingId);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [notice, setNotice] = useState('');
  const pendingRef = useRef(false);
  const activeIdRef = useRef(bookingId);
  activeIdRef.current = bookingId;

  useEffect(() => {
    activeIdRef.current = bookingId;
    setConfirming(false);
    setCancelling(false);
    setCancelError('');
    setNotice('');
    pendingRef.current = false;
    return () => { activeIdRef.current = null; };
  }, [bookingId]);

  async function submitCancel() {
    if (pendingRef.current || !isCancellable(booking)) return;
    const id = booking.id;
    pendingRef.current = true;
    setCancelling(true);
    setCancelError('');
    try {
      await cancelBooking(id, request);
      if (activeIdRef.current !== id) return;
      setConfirming(false);
      setNotice('Booking cancelled. Your tickets are no longer valid.');
      reload();
    } catch (failure) {
      if (activeIdRef.current !== id) return;
      setCancelError(failure.message || 'Could not cancel this booking.');
      if (failure.status === 409) {
        setConfirming(false);
        reload();
      }
    } finally {
      if (activeIdRef.current === id) {
        pendingRef.current = false;
        setCancelling(false);
      }
    }
  }

  if (status === 'loading') return <section className="m4-booking card wide"><h1>Booking details</h1><p className="muted" role="status">Loading booking...</p></section>;
  if (status === 'error') return <section className="m4-booking card wide"><h1>Booking details</h1><p className="error" role="alert">{error?.message || 'Could not load this booking.'}</p><button type="button" onClick={reload}>Try again</button><Link className="button-link secondary" to="/bookings">Back to My Bookings</Link></section>;
  if (!booking) return <section className="m4-booking card wide"><h1>Booking details</h1><div className="placeholder"><h2>Booking not found</h2><p>This booking does not exist on your account, or the link is wrong.</p></div><Link className="button-link" to="/bookings">Back to My Bookings</Link></section>;

  const tickets = Array.isArray(booking.tickets) ? booking.tickets : [];
  const eligible = isCancellable(booking);
  return (
    <section className="m4-booking card wide">
      <div className="flex"><h1>{booking.event?.title || 'Event unavailable'}</h1><Link className="button-link secondary" to="/bookings">Back to My Bookings</Link></div>
      {booking.event?.id && <Link className="button-link" to={`/events/${encodeURIComponent(booking.event.id)}`} state={{ booking }}>View event page</Link>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {cancelError && <p className="error" role="alert">{cancelError}</p>}

      <dl className="detail-grid">
        <div><dt>Event date</dt><dd>{formatDateTime(booking.event?.startsAt)}</dd></div>
        <div><dt>Venue</dt><dd>{booking.event?.venue || 'Unavailable'}</dd></div>
        <div><dt>Ticket type</dt><dd>{booking.ticketType?.name || 'Unavailable'}</dd></div>
        <div><dt>Quantity</dt><dd>{booking.quantity}</dd></div>
        <div><dt>Total paid</dt><dd>{formatMoney(booking.totalPiasters)}</dd></div>
        <div><dt>Booking ID</dt><dd><code>{booking.id}</code></dd></div>
        <div><dt>Booked on</dt><dd>{formatDateTime(booking.createdAt)}</dd></div>
        <div><dt>Booking status</dt><dd><span className={`badge ${booking.status === 'cancelled' ? 'badge-cancelled' : booking.status === 'confirmed' ? 'badge-confirmed' : 'badge-event'}`}>{booking.status === 'cancelled' ? `Cancelled${booking.cancelledAt ? ` · ${formatDateTime(booking.cancelledAt)}` : ''}` : booking.status === 'confirmed' ? 'Confirmed' : 'Unavailable'}</span></dd></div>
        <div><dt>Event status</dt><dd><span className={`badge ${booking.event?.status === 'published' ? 'badge-confirmed' : 'badge-event'}`}>{booking.event?.status === 'cancelled' ? 'Event cancelled by organizer' : booking.event?.status === 'published' ? 'Published' : 'Unavailable'}</span></dd></div>
        <div><dt>Checkout</dt><dd>{booking.checkoutMethod === 'simulated' ? 'Simulated checkout' : 'Unavailable'}</dd></div>
      </dl>

      <h2>My Tickets ({tickets.length})</h2>
      {tickets.length === 0 ? <p className="muted">No tickets were issued for this booking.</p> : (
        <ul className="ticket-list">
          {tickets.map((ticket, index) => (
            <li key={ticket.id || ticket.ticketCode} className="ticket-row">
              <div><strong>Ticket {index + 1} of {tickets.length}</strong><p className="muted">Status: {ticketStatusLabel(ticket.status)}{ticket.checkedInAt ? ` · ${formatDateTime(ticket.checkedInAt)}` : ''}</p></div>
              <TicketQR ticket={ticket} booking={booking} />
            </li>
          ))}
        </ul>
      )}

      <h2>Cancel booking</h2>
      {booking.status === 'cancelled' && <p className="muted">This booking is already cancelled.</p>}
      {booking.status !== 'cancelled' && !eligible && <p className="muted">Cancellation is not available for this booking. The event may have started, a ticket may have been used, or event data may be unavailable.</p>}
      {eligible && !confirming && <button type="button" className="danger" onClick={() => { setConfirming(true); setCancelError(''); }}>Cancel booking</button>}
      {confirming && eligible && (
        <div className="confirm-box" role="alertdialog" aria-label="Confirm booking cancellation">
          <p>Cancel your booking for <strong>{booking.event?.title || 'this event'}</strong> ({booking.quantity} {booking.quantity === 1 ? 'ticket' : 'tickets'}, {formatMoney(booking.totalPiasters)})? This cannot be undone.</p>
          <div className="flex">
            <button type="button" className="danger" onClick={submitCancel} disabled={cancelling}>{cancelling ? 'Cancelling...' : 'Yes, cancel this booking'}</button>
            <button type="button" className="secondary" onClick={() => { setConfirming(false); setCancelError(''); }} disabled={cancelling}>Keep booking</button>
          </div>
        </div>
      )}
    </section>
  );
}
