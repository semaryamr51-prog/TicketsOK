import { useEffect, useState } from 'react';
import { apiRequest, ApiError } from '../../../shared/api.js';
import { extractEvent, formatDate, formatPrice, errorMessage } from './eventUtils.js';
import { navigate } from './useHashRoute.js';
import './discovery.css';

export default function EventDetails({ eventId }) {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setEvent(null);
    apiRequest(`/api/events/${encodeURIComponent(eventId)}`)
      .then((data) => active && setEvent(extractEvent(data)))
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load this event.'));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [eventId]);

  return (
    <section className="m3-page" aria-live="polite">
      <button type="button" className="tk-secondary-button" onClick={() => navigate('#/events')}>
        ← Back to events
      </button>

      {loading && <p className="tk-loading" role="status">Loading event…</p>}
      {error && <div className="tk-error-alert" role="alert">{error}</div>}

      {event && (
        <article className="m3-details">
          {/* M5 widget mount slot: top banner (e.g. promotions, alerts) */}
          <div
            id="m5-widget-event-top"
            data-widget-slot="event-details-top"
            data-event-id={event.id}
          />

          <div
            className="m3-details-cover"
            style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined}
            aria-hidden="true"
          />

          <header className="m3-page-header">
            {event.category && <span className="m3-chip">{event.category}</span>}
            <h1>{event.title}</h1>
            <p className="m3-meta">{formatDate(event.startsAt)}</p>
            <p className="m3-meta">{[event.venue, event.city].filter(Boolean).join(' · ')}</p>
          </header>

          <div className="m3-details-layout">
            <div className="m3-details-main">
              <h2>About this event</h2>
              <p>{event.description || 'No description provided.'}</p>

              {/* M5 widget mount slot: main content (e.g. weather, map, recommendations) */}
              <div
                id="m5-widget-event-main"
                data-widget-slot="event-details-main"
                data-event-id={event.id}
              />
            </div>

            <aside className="m3-details-side">
              <h2>Tickets</h2>
              {event.tickets.length === 0 ? (
                <div className="tk-empty-state"><p>No tickets available.</p></div>
              ) : (
                <ul className="m3-ticket-list">
                  {event.tickets.map((t) => (
                    <li key={t.id} className="m3-ticket-row">
                      <span>{t.name}</span>
                      <strong>{formatPrice(t.price, t.currency)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="tk-primary-button"
                disabled={event.tickets.length === 0}
                onClick={() => navigate(`#/events/${encodeURIComponent(event.id)}/checkout`)}
              >
                Select tickets
              </button>

              {/* M5 widget mount slot: sidebar (e.g. share, reviews, calendar) */}
              <div
                id="m5-widget-event-sidebar"
                data-widget-slot="event-details-sidebar"
                data-event-id={event.id}
              />
            </aside>
          </div>
        </article>
      )}
    </section>
  );
}