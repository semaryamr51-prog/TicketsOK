import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, cancelBooking, fetchMyBookingsWithEvents } from './api.js';
import { formatDateTime, formatMoney, isCancellable, ticketStatusLabel } from './format.js';
import TicketQRSlot from './TicketQR.jsx';

export default function BookingDetail({ bookingId, onSessionExpired }) {
  const [status, setStatus] = useState('loading');
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);

    try {
      const items = await fetchMyBookingsWithEvents();
      const found = items.find((item) => item.id === bookingId) || null;
      setBooking(found);
      setStatus(found ? 'ready' : 'missing');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired?.();
        setError({ kind: 'auth', message: 'Your session expired. Please sign in again.' });
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ kind: 'forbidden', message: 'This account is not allowed to view this booking.' });
      } else {
        setError({ kind: 'failed', message: err.message || 'Could not load this booking.' });
      }
      setStatus('error');
    }
  }, [bookingId, onSessionExpired]);

  useEffect(() => {
    load();
  }, [load, reloadToken]);

  const submitCancel = async () => {
    setCancelling(true);
    setCancelError(null);

    try {
      await cancelBooking(booking.id);
      setConfirming(false);
      setNotice('Booking cancelled. Ticket availability was restored by the server.');
      setReloadToken((value) => value + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onSessionExpired?.();
      setCancelError(err.message || 'Could not cancel this booking.');
    } finally {
      setCancelling(false);
    }
  };

  if (status === 'loading') {
    return (
      <section className="card wide">
        <h1>Booking details</h1>
        <p className="muted">Loading booking...</p>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section className="card wide">
        <h1>Booking details</h1>
        <p className="error" role="alert">{error.message}</p>
        {error.kind === 'failed' && (
          <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
            Try again
          </button>
        )}
        <a className="button-link" href="#/bookings">Back to My Bookings</a>
      </section>
    );
  }

  if (status === 'missing') {
    return (
      <section className="card wide">
        <h1>Booking details</h1>
        <div className="placeholder">
          <h2>Booking not found</h2>
          <p>This booking does not exist on your account, or the link is wrong.</p>
        </div>
        <a className="button-link" href="#/bookings">Back to My Bookings</a>
      </section>
    );
  }
  const tickets = Array.isArray(booking.tickets) ? booking.tickets : [];
  const eligible = isCancellable(booking);

  return (
    <section className="card wide">
      <div className="flex">
        <h1>{booking.event?.title || 'Event unavailable'}</h1>
        <a className="button-link secondary" href="#/bookings">Back to My Bookings</a>
      </div>

      {booking.event?.id && (
        <p>
          <a className="button-link" href={`#/events/${booking.event.id}`}>View event page</a>
        </p>
      )}

      {notice && <p className="notice" role="status">{notice}</p>}

      <dl className="detail-grid">
        <div><dt>Event date</dt><dd>{formatDateTime(booking.event?.startsAt)}</dd></div>
        <div><dt>Venue</dt><dd>{booking.event?.venue || 'Unavailable'}</dd></div>
        <div><dt>Ticket type</dt><dd>{booking.ticketType?.name || 'Unavailable'}</dd></div>
        <div><dt>Quantity</dt><dd>{booking.quantity}</dd></div>
        <div><dt>Total paid</dt><dd>{formatMoney(booking.totalPiasters)}</dd></div>
        <div><dt>Booking ID</dt><dd><code>{booking.id}</code></dd></div>
        <div><dt>Booked on</dt><dd>{formatDateTime(booking.createdAt)}</dd></div>
        <div>
          <dt>Booking status</dt>
          <dd>
            {booking.status === 'cancelled' ? (
              <span className="badge badge-cancelled">
                Cancelled{booking.cancelledAt ? ` · ${formatDateTime(booking.cancelledAt)}` : ''}
              </span>
            ) : (
              <span className="badge badge-confirmed">Confirmed</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Event status</dt>
          <dd>
            {booking.event?.status === 'cancelled'
              ? <span className="badge badge-event">Event cancelled by organizer</span>
              : <span className="badge badge-confirmed">Published</span>}
          </dd>
        </div>
        <div>
          <dt>Checkout</dt>
          <dd>{booking.checkoutMethod === 'simulated' ? 'Simulated checkout' : 'Unavailable'}</dd>
        </div>
      </dl>
      <h2>My Tickets ({tickets.length})</h2>
      {tickets.length === 0 ? (
        <p className="muted">No tickets were issued for this booking.</p>
      ) : (
        <ul className="ticket-list">
          {tickets.map((ticket, index) => (
            <li key={ticket.id} className="ticket-row">
              <div>
                <strong>Ticket {index + 1} of {tickets.length}</strong>
                <p className="muted">
                  Status: {ticketStatusLabel(ticket.status)}
                  {ticket.status === 'used' && ticket.checkedInAt
                    ? ` · ${formatDateTime(ticket.checkedInAt)}`
                    : ''}
                </p>
              </div>
              <TicketQRSlot ticket={ticket} />
            </li>
          ))}
        </ul>
      )}

      <h2>Cancel booking</h2>
      {booking.status === 'cancelled' && <p className="muted">This booking is already cancelled.</p>}

      {booking.status !== 'cancelled' && !eligible && (
        <p className="muted">
          Cancellation is not available: the event has already started, or a ticket has been used.
        </p>
      )}

      {booking.status !== 'cancelled' && eligible && !confirming && (
        <button
          type="button"
          className="danger"
          onClick={() => { setConfirming(true); setCancelError(null); }}
        >
          Cancel booking
        </button>
      )}

      {confirming && (
        <div className="confirm-box" role="alertdialog" aria-label="Confirm booking cancellation">
          <p>
            Cancel your booking for <strong>{booking.event?.title || 'this event'}</strong> ({booking.quantity}{' '}
            {booking.quantity === 1 ? 'ticket' : 'tickets'}, {formatMoney(booking.totalPiasters)})?
            This cannot be undone.
          </p>
          {cancelError && <p className="error" role="alert">{cancelError}</p>}
          <div className="flex">
            <button type="button" className="danger" onClick={submitCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Yes, cancel this booking'}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => { setConfirming(false); setCancelError(null); }}
              disabled={cancelling}
            >
              Keep booking
            </button>
          </div>
        </div>
      )}
    </section>
  );
}