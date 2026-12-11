import { useEffect, useMemo, useState } from 'react';
import { apiRequest, ApiError } from '../../../shared/api.js';
import { useAuth } from '../../../shared/auth.jsx';
import { extractEvent, formatDate, formatPrice, errorMessage } from '../discovery/eventUtils.js';
import { navigate } from '../discovery/useHashRoute.js';
import '../discovery/discovery.css';

const MAX_PER_TYPE = 10;

export default function TicketCheckout({ eventId }) {
  const auth = useAuth() || {};
  const user = auth.user ?? auth.currentUser ?? null;

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [quantities, setQuantities] = useState({});
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    apiRequest(`/api/events/${encodeURIComponent(eventId)}`)
      .then((data) => active && setEvent(extractEvent(data)))
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load this event.'));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [eventId]);

  const lines = useMemo(() => {
    if (!event) return [];
    return event.tickets
      .map((t) => ({ ticket: t, quantity: quantities[t.id] || 0 }))
      .filter((l) => l.quantity > 0);
  }, [event, quantities]);

  const totalQty = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + l.quantity * l.ticket.price, 0);
  const currency = event?.tickets[0]?.currency || 'USD';

  function maxFor(ticket) {
    const avail = ticket.available;
    return typeof avail === 'number' ? Math.max(0, Math.min(MAX_PER_TYPE, avail)) : MAX_PER_TYPE;
  }

  function setQty(ticket, next) {
    const clamped = Math.max(0, Math.min(maxFor(ticket), next));
    setQuantities((q) => ({ ...q, [ticket.id]: clamped }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (totalQty === 0 || !accepted || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const data = await apiRequest('/api/bookings', {
        method: 'POST',
        body: {
          eventId: event.id,
          items: lines.map((l) => ({ ticketTypeId: l.ticket.id, quantity: l.quantity })),
          simulatedCheckoutAccepted: true,
        },
      });
      const bookingId =
        data?.booking?.id ?? data?.booking?.bookingId ?? data?.id ?? data?.bookingId ?? data?.data?.id;
      if (!bookingId) throw new Error('Booking was created but no booking ID was returned.');
      navigate(`#/bookings/${encodeURIComponent(bookingId)}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : errorMessage(err, 'Checkout failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="m3-page">
      <button
        type="button"
        className="tk-secondary-button"
        onClick={() => navigate(`#/events/${encodeURIComponent(eventId)}`)}
      >
        ← Back to event
      </button>

      {loading && <p className="tk-loading" role="status">Loading tickets…</p>}
      {loadError && <div className="tk-error-alert" role="alert">{loadError}</div>}

      {event && (
        <form className="m3-checkout" onSubmit={handleSubmit} noValidate>
          <header className="m3-page-header">
            <h1>Select tickets</h1>
            <p className="m3-meta">{event.title} · {formatDate(event.startsAt)}</p>
            {user && <p className="m3-meta">Booking as {user.name ?? user.fullName ?? user.email}</p>}
          </header>

          {event.tickets.length === 0 ? (
            <div className="tk-empty-state"><p>No tickets available for this event.</p></div>
          ) : (
            <ul className="m3-ticket-list">
              {event.tickets.map((t) => {
                const qty = quantities[t.id] || 0;
                const max = maxFor(t);
                const soldOut = max === 0;
                return (
                  <li key={t.id} className="m3-ticket-row">
                    <div>
                      <strong>{t.name}</strong>
                      <div className="m3-meta">
                        {formatPrice(t.price, t.currency)}
                        {typeof t.available === 'number' && ` · ${t.available} left`}
                      </div>
                    </div>
                    {soldOut ? (
                      <span className="m3-chip m3-chip-muted">Sold out</span>
                    ) : (
                      <div className="m3-qty" role="group" aria-label={`Quantity for ${t.name}`}>
                        <button
                          type="button"
                          className="tk-secondary-button"
                          onClick={() => setQty(t, qty - 1)}
                          disabled={qty <= 0}
                          aria-label={`Decrease ${t.name}`}
                        >
                          −
                        </button>
                        <span className="m3-qty-value" aria-live="polite">{qty}</span>
                        <button
                          type="button"
                          className="tk-secondary-button"
                          onClick={() => setQty(t, qty + 1)}
                          disabled={qty >= max}
                          aria-label={`Increase ${t.name}`}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="m3-summary">
            <h2>Order summary</h2>
            {lines.length === 0 ? (
              <p className="m3-meta">No tickets selected yet.</p>
            ) : (
              <ul className="m3-summary-list">
                {lines.map((l) => (
                  <li key={l.ticket.id}>
                    <span>{l.quantity} × {l.ticket.name}</span>
                    <span>{formatPrice(l.quantity * l.ticket.price, l.ticket.currency)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="m3-total">
              <span>Total</span>
              <strong>{formatPrice(total, currency)}</strong>
            </div>
          </div>

          <div className="tk-field m3-simulated">
            <label className="m3-checkbox">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                I understand this is a <strong>simulated checkout</strong>. No real payment will be
                processed.
              </span>
            </label>
          </div>

          {submitError && <div className="tk-error-alert" role="alert">{submitError}</div>}

          <button
            type="submit"
            className="tk-primary-button"
            disabled={totalQty === 0 || !accepted || submitting}
          >
            {submitting ? 'Processing…' : `Confirm booking (${formatPrice(total, currency)})`}
          </button>
        </form>
      )}
    </section>
  );
}