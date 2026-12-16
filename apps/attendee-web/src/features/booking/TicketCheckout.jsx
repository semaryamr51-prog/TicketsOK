import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest, ApiError } from '../../../../shared/api.js';
import { useAuth } from '../../../../shared/auth.jsx';
import { extractEvent, formatDate, formatPrice, errorMessage } from '../discovery/eventUtils.js';
import '../discovery/discovery.css';

const MAX_PER_ORDER = 20;

export default function TicketCheckout() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const { user, request, status } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [ticketTypeId, setTicketTypeId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const submittingRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    setSubmitError('');
    setAccepted(false);
  }, [eventId]);

  useEffect(() => {
    const controller = new AbortController();
    const generation = ++generationRef.current;
    const current = () => !controller.signal.aborted && generationRef.current === generation;
    setLoading(true);
    setLoadError('');
    setEvent(null);
    setTicketTypeId('');
    setQuantity(1);
    setAccepted(false);
    setSubmitting(false);
    submittingRef.current = false;
    apiRequest(`/api/events/${encodeURIComponent(eventId)}`, { signal: controller.signal })
      .then((data) => {
        if (!current()) return;
        const loaded = extractEvent(data);
        setEvent(loaded);
        const first = loaded.status === 'published' && loaded.tickets.find((ticket) => ticket.purchasable);
        if (first) setTicketTypeId(first.id);
      })
      .catch((err) => {
        if (!current() || err?.name === 'AbortError') return;
        setLoadError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load this event.'));
      })
      .finally(() => current() && setLoading(false));
    return () => {
      controller.abort();
      if (generationRef.current === generation) generationRef.current += 1;
    };
  }, [eventId, reloadVersion]);

  const selected = useMemo(
    () => event?.status === 'published' ? event.tickets.find((ticket) => ticket.id === ticketTypeId && ticket.purchasable) || null : null,
    [event, ticketTypeId]
  );
  const maxQty = selected ? Math.min(MAX_PER_ORDER, selected.remaining) : 0;
  const totalPiasters = selected ? selected.pricePiasters * quantity : 0;
  const canSubmit = status === 'authenticated' && user?.role === 'attendee' && Boolean(selected) && Number.isInteger(quantity) && quantity >= 1 && quantity <= maxQty && accepted && !submitting;

  function selectTicket(ticket) {
    if (submittingRef.current || event?.status !== 'published' || !ticket.purchasable) return;
    setTicketTypeId(ticket.id);
    setQuantity((value) => Math.max(1, Math.min(value, MAX_PER_ORDER, ticket.remaining)));
  }

  async function handleSubmit(input) {
    input.preventDefault();
    if (!canSubmit || submittingRef.current) return;
    const generation = generationRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      const booking = await request('/api/bookings', {
        method: 'POST',
        body: {
          eventId: event.id,
          ticketTypeId: selected.id,
          quantity,
          simulatedCheckoutAccepted: true,
        },
      });
      if (generationRef.current !== generation) return;
      const bookingId = booking?.id;
      if (typeof bookingId !== 'string' || !bookingId) throw new Error('Booking was created but no booking ID was returned.');
      navigate(`/bookings/${encodeURIComponent(bookingId)}`, { state: { booking } });
    } catch (err) {
      if (generationRef.current !== generation) return;
      setSubmitError(err instanceof ApiError ? err.message : errorMessage(err, 'Checkout failed.'));
      if (err.status === 409) {
        setAccepted(false);
        setReloadVersion((value) => value + 1);
      }
    } finally {
      if (generationRef.current === generation) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  return (
    <section className="m3-page">
      <Link className="tk-secondary-button m3-link-button" to={`/events/${encodeURIComponent(eventId)}`}>
        ← Back to event
      </Link>

      {loading && <p className="tk-loading" role="status">Loading tickets…</p>}
      {loadError && <div className="tk-error-alert" role="alert">{loadError}</div>}
      {submitError && <div className="tk-error-alert" role="alert">{submitError}</div>}

      {event && (
        <form className="m3-checkout" onSubmit={handleSubmit} noValidate>
          <header className="m3-page-header">
            <h1>Select tickets</h1>
            <p className="m3-meta">{event.title} · {formatDate(event.startsAt)}</p>
            {user && <p className="m3-meta">Booking as {user.fullName || user.email}</p>}
          </header>

          {event.status !== 'published' && <div className="tk-error-alert" role="alert">This event is cancelled. Tickets cannot be booked.</div>}

          {event.tickets.length === 0 ? (
            <div className="tk-empty-state"><p>No tickets available for this event.</p></div>
          ) : (
            <ul className="m3-ticket-list">
              {event.tickets.map((t) => {
                const isSelected = event.status === 'published' && t.id === ticketTypeId && t.purchasable;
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
                        disabled={submitting || event.status !== 'published' || !t.purchasable}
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
                          disabled={submitting || quantity <= 1}
                          aria-label={`Decrease ${t.name}`}
                        >
                          −
                        </button>
                        <span className="m3-qty-value" aria-live="polite">{quantity}</span>
                        <button
                          type="button"
                          className="tk-secondary-button"
                          onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                          disabled={submitting || quantity >= maxQty}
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
                disabled={submitting}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                I understand this is a <strong>simulated checkout</strong>. No real payment will be
                processed.
              </span>
            </label>
          </div>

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
