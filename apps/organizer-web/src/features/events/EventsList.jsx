import React, { useState } from 'react';
import { EmptyState, ErrorAlert, EventImage, Loading, StatusBadge } from '../../components/ui.jsx';
import { EVENT_STATUS, formatDateTime, statusOf } from '../../lib/format.js';
import { useOrganizerEvents } from '../../lib/useLoad.js';

function totals(event) {
  const types = event.ticketTypes || [];
  return {
    types: types.length,
    sold: types.reduce((sum, type) => sum + type.soldCount, 0),
    capacity: types.reduce((sum, type) => sum + type.capacity, 0),
  };
}

function EventCard({ event }) {
  const status = statusOf(EVENT_STATUS, event.status);
  const stats = totals(event);
  const cancelled = event.status === 'cancelled';
  return (
    <li className="org-card org-event-card">
      <EventImage className="org-event-image" src={event.imageUrl} />
      <div className="org-card-body">
        <div className="org-card-head">
          <h3><a href={`#/events/${event.id}`}>{event.title}</a></h3>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
        <p className="org-meta">{formatDateTime(event.startsAt)}</p>
        <p className="org-meta">{event.venue} &middot; {event.category}</p>
        <p className="org-meta">
          {stats.types === 0 ? 'No ticket types yet' : `${stats.types} ticket type${stats.types === 1 ? '' : 's'} - ${stats.sold} / ${stats.capacity} allocated`}
        </p>
        <div className="org-actions">
          <a className="org-btn org-btn-primary org-btn-small" href={`#/events/${event.id}`}>Manage</a>
          <a className="org-btn org-btn-secondary org-btn-small" href={`#/events/${event.id}/bookings`}>Bookings</a>
          {!cancelled && <a className="org-btn org-btn-secondary org-btn-small" href={`#/events/${event.id}/edit`}>Edit</a>}
        </div>
      </div>
    </li>
  );
}

export default function EventsList() {
  const { status, data, error, reload } = useOrganizerEvents();
  const [filter, setFilter] = useState('all');
  const items = data?.items || [];
  const visible = items.filter((item) => filter === 'all' || item.status === filter);

  return (
    <section aria-labelledby="org-events-title">
      <div className="org-section-head">
        <div>
          <h2 id="org-events-title">My events</h2>
          <p className="org-muted">Only events created by your account are listed here.</p>
        </div>
        <a className="org-btn org-btn-primary" href="#/events/new">Create event</a>
      </div>

      <div className="org-toolbar">
        <label htmlFor="org-filter">Show</label>
        <select id="org-filter" className="org-input org-input-inline" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">All events</option>
          <option value="published">Published</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button type="button" className="org-btn org-btn-secondary org-btn-small" onClick={reload} disabled={status === 'loading'}>Refresh</button>
      </div>

      {status === 'error' && (
        <div>
          <ErrorAlert error={error} title="Could not load your events" />
          <button type="button" className="org-btn org-btn-secondary" onClick={reload}>Try again</button>
        </div>
      )}
      {status === 'loading' && !data && <Loading label="Loading your events..." />}
      {data && items.length === 0 && (
        <EmptyState title="You have no events yet" action={<a className="org-btn org-btn-primary" href="#/events/new">Create your first event</a>}>
          Create an event, then add ticket types so attendees can book.
        </EmptyState>
      )}
      {data && items.length > 0 && visible.length === 0 && <EmptyState title="No events match this filter" />}
      {visible.length > 0 && <ul className="org-grid">{visible.map((event) => <EventCard key={event.id} event={event} />)}</ul>}
    </section>
  );
}
