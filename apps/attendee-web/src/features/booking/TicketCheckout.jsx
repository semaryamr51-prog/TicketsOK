import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest, ApiError } from '../../../../shared/api.js';
import { useAuth } from '../../../../shared/auth.jsx';
import { extractEvent, formatDate, formatPrice, errorMessage } from '../discovery/eventUtils.js';
import '../discovery/discovery.css';

const MAX_PER_ORDER = 10;
const TOKEN_KEY = 'tickets_ok_access_token';

function readStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export default function TicketCheckout() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const auth = useAuth() || {};
  const user = auth.user ?? auth.currentUser ?? null;
  const authRequest = auth.authRequest ?? auth.authenticatedRequest ?? auth.request;

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [ticketTypeId, setTicketTypeId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setEvent(null);
    setTicketTypeId('');
    setQuantity(1);
    apiRequest(`/api/events/${encodeURIComponent(eventId)}`)
      .then((data) => {
        if (!active) return;
        const loaded = extractEvent(data);
        setEvent(loaded);
        const first = loaded.tickets.find((t) => t.purchasable);
        if (first) setTicketTypeId(first.id);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load this event.'));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [eventId]);

  const selected = useMemo(
    () => (event ? event.tickets.find((t) => t.id === ticketTypeId && t.purchasable) || null : null),
    [event, ticketTypeId]
  );

  const maxQty = selected ? Math.min(MAX_PER_ORDER, selected.remaining) : 0;
  const totalPiasters = selected ? selected.pricePiasters * quantity : 0;
  const canSubmit = Boolean(selected) && quantity >= 1 && quantity <= maxQty && accepted && !submitting;

  function selectTicket(ticket) {
    if (!ticket.purchasable) return;
    setTicketTypeId(ticket.id);
    setQuantity((q) => Math.max(1, Math.min(q, Math.min(MAX_PER_ORDER, ticket.remaining))));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    const token = auth.token || readStoredToken();
    if (typeof authRequest !== 'function' && !token) {
      setSubmitError('Authentication is unavailable. Please sign in again.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        eventId: event.id,
        ticketTypeId: selected.id,
        quantity,
        simulatedCheckoutAccepted: true,
      };
      const data =
        typeof authRequest === 'function'
          ? await authRequest('/api/bookings', { method: 'POST', body: payload })
          : await apiRequest('/api/bookings', { method: 'POST', token, body: payload });
      const booking = data?.booking ?? data;
      const bookingId = booking?.id ?? booking?.bookingId ?? booking?._id;
      if (!bookingId) throw new Error('Booking was created but no booking ID was returned.');
      navigate(`/bookings/${encodeURIComponent(bookingId)}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : errorMessage(err, 'Checkout failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="m3-page">
      <Link className="tk-secondary-button m3-link-button" to={`/events/${encodeURIComponent(eventId)}`}>
        ← Back to event
      </Link>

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
                const isSelected = t.id === ticketTypeId && t.purchasable;
                return (
                  <li
                    key={t.id}
                    className={`m3-ticket-row${isSelected ? ' m3-ticket-row-selected' : ''}`}
                  >
                    <label className="m3-ticket-choice">
                      <input
                        type="radio"
                        name="ticketType"
                        value={t.id}
                        checked={isSelected}
                        disabled={!t.purchasable}
                        onChange={() => selectTicket(t)}
                      />
                      <span>
                        <strong>{t.name}</strong>
                        <span className="m3-meta m3-block">
                          {formatPrice(t.pricePiasters)}
                          {t.remaining !== null && t.remaining > 0 && ` · ${t.remaining} left`}
                        </span>
                      </span>
                    </label>
                    {!t.purchasable && (
                      <span className="m3-chip m3-chip-muted">
                        {t.remaining === 0 ? 'Sold out' : 'Unavailable'}
                      </span>
                    )}
                    {isSelected && (
                      <div className="m3-qty" role="group" aria-label={`Quantity for ${t.name}`}>
                        <button
                          type="button"
                          className="tk-secondary-button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          disabled={quantity <= 1}
                          aria-label={`Decrease ${t.name}`}
                        >
                          −
                        </button>
                        <span className="m3-qty-value" aria-live="polite">{quantity}</span>
                        <button
                          type="button"
                          className="tk-secondary-button"
                          onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                          disabled={quantity >= maxQty}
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
            {selected ? (
              <ul className="m3-summary-list">
                <li>
                  <span>{quantity} × {selected.name}</span>
                  <span>{formatPrice(totalPiasters)}</span>
                </li>
              </ul>
            ) : (
              <p className="m3-meta">No tickets selected yet.</p>
            )}
            <div className="m3-total">
              <span>Total</span>
              <strong>{selected ? formatPrice(totalPiasters) : '—'}</strong>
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

          <button type="submit" className="tk-primary-button" disabled={!canSubmit}>
            {submitting
              ? 'Processing…'
              : selected
                ? `Confirm booking (${formatPrice(totalPiasters)})`
                : 'Select a ticket'}
          </button>
        </form>
      )}
    </section>
  );
}