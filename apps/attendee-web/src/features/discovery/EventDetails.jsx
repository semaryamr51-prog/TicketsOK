import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiRequest } from '../../../../shared/api.js';
import { useAuth } from '../../../../shared/auth.jsx';
import { EventFeedback } from '../feedback/index.js';
import { extractEvent, formatDate, formatPrice, errorMessage } from './eventUtils.js';
import './discovery.css';

export default function EventDetails() {
  const { eventId } = useParams();
  const { state: navigationState } = useLocation();
  const { user } = useAuth();
  const [state, setState] = useState({ eventId, status: 'loading', event: null, error: '' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ eventId, status: 'loading', event: null, error: '' });
    apiRequest(`/api/events/${encodeURIComponent(eventId)}`, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const event = extractEvent(data);
        if (!event.id) throw new Error('Unable to load this event.');
        setState({ eventId, status: 'ready', event, error: '' });
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setState({ eventId, status: 'error', event: null, error: errorMessage(error, 'Unable to load this event.') });
      });
    return () => controller.abort();
  }, [eventId, version]);

  const current = state.eventId === eventId ? state : { status: 'loading', event: null, error: '' };
  const event = current.event;
  const booking = navigationState?.booking;
  const bookingId = event && booking?.eventId === event.id && booking?.attendeeId === user?.id ? booking.id : undefined;

  return (
    <section className="m3-page">
      <Link className="tk-secondary-button m3-link-button" to="/events">← Back to events</Link>
      {current.status === 'loading' && <p className="tk-loading" role="status">Loading event…</p>}
      {current.status === 'error' && <div className="tk-error-alert" role="alert">{current.error} <button type="button" className="tk-secondary-button" onClick={() => setVersion((value) => value + 1)}>Try again</button></div>}

      {event && (
        <article className="m3-details">
          <div className="m3-details-cover" style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined} aria-hidden="true" />
          <header className="m3-page-header">
            {event.category && <span className="m3-chip">{event.category}</span>}
            <h1>{event.title}</h1>
            <p className="m3-meta">{formatDate(event.startsAt)}</p>
            <p className="m3-meta">{event.venue}</p>
          </header>

          {event.status === 'cancelled' && <div className="tk-error-alert" role="status">This event is cancelled. Booking is closed.</div>}
          <div className="m3-details-layout">
            <div className="m3-details-main">
              <h2>About this event</h2>
              <p className="m3-description">{event.description || 'No description provided.'}</p>
            </div>
            <aside className="m3-details-side">
              <h2>Tickets</h2>
              {event.tickets.length === 0 ? <div className="tk-empty-state"><p>No tickets available.</p></div> : (
                <ul className="m3-ticket-list">
                  {event.tickets.map((ticket) => (
                    <li key={ticket.id} className="m3-ticket-row">
                      <span>{ticket.name}</span>
                      <strong>{formatPrice(ticket.pricePiasters)}</strong>
                      <span className="m3-meta">{event.status !== 'published' ? 'Unavailable' : ticket.remaining === 0 ? 'Sold out' : ticket.remaining !== null ? `${ticket.remaining} left` : 'Availability unavailable'}</span>
                    </li>
                  ))}
                </ul>
              )}
              {event.tickets.some((ticket) => ticket.purchasable)
                ? <Link className="tk-primary-button m3-link-button" to={`/events/${encodeURIComponent(event.id)}/checkout`}>Select tickets</Link>
                : <button type="button" className="tk-primary-button" disabled>Select tickets</button>}
            </aside>
          </div>

          <EventFeedback eventId={event.id} organizerId={event.organizerId} bookingId={bookingId} />
        </article>
      )}
    </section>
  );
}
