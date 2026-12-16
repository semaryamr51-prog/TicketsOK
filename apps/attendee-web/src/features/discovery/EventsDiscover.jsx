import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../../../shared/api.js';
import { buildEventsPath, extractEvents, formatDate, formatPrice, errorMessage } from './eventUtils.js';
import './discovery.css';

export default function EventsDiscover() {
  const [params, setParams] = useSearchParams();
  const query = params.get('search') || '';
  const category = params.get('category') || 'all';
  const date = params.get('date') || '';
  const path = buildEventsPath({ search: query, category, date });
  const [state, setState] = useState({ path, status: 'loading', events: [], error: '' });
  const [categories, setCategories] = useState([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ path, status: 'loading', events: [], error: '' });
    apiRequest(path, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const events = extractEvents(data);
        setCategories((current) => [...new Set([...current, ...events.map((event) => event.category).filter(Boolean)])]);
        setState({ path, status: 'ready', events, error: '' });
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return;
        setState({ path, status: 'error', events: [], error: errorMessage(error, 'Unable to load events.') });
      });
    return () => controller.abort();
  }, [path, version]);

  const current = state.path === path ? state : { status: 'loading', events: [], error: '' };
  const options = [...new Set([...categories, category !== 'all' ? category : null].filter(Boolean))];
  function changeFilter(name, value) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (!value || value === 'all') next.delete(name);
      else next.set(name, value);
      return next;
    }, { replace: true });
  }

  return (
    <section className="m3-page" aria-labelledby="m3-discover-title" aria-busy={current.status === 'loading'}>
      <header className="m3-page-header">
        <h1 id="m3-discover-title">Discover events</h1>
        <p>Find your next experience and book tickets in seconds.</p>
      </header>

      <div className="m3-filters">
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-search">Search</label>
          <input id="m3-search" className="tk-input" type="search" maxLength={100} placeholder="Search by title or description" value={query} onChange={(event) => changeFilter('search', event.target.value)} />
        </div>
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-category">Category</label>
          <select id="m3-category" className="tk-input" value={category} onChange={(event) => changeFilter('category', event.target.value)}>
            <option value="all">All categories</option>
            {options.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-date">Date (UTC)</label>
          <input id="m3-date" className="tk-input" type="date" value={date} onChange={(event) => changeFilter('date', event.target.value)} />
        </div>
      </div>

      {current.status === 'loading' && <p className="tk-loading" role="status">Loading events…</p>}
      {current.status === 'error' && <div className="tk-error-alert" role="alert">{current.error} <button type="button" className="tk-secondary-button" onClick={() => setVersion((value) => value + 1)}>Try again</button></div>}
      {current.status === 'ready' && current.events.length === 0 && <div className="tk-empty-state"><h2>No events found</h2><p>Try adjusting your search or filters.</p></div>}

      <ul className="m3-event-grid">
        {current.events.map((event) => (
          <li key={event.id} className="m3-event-card">
            <div className="m3-event-cover" style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined} aria-hidden="true" />
            <div className="m3-event-body">
              {event.category && <span className="m3-chip">{event.category}</span>}
              <h2>{event.title}</h2>
              <p className="m3-meta">{formatDate(event.startsAt)}</p>
              <p className="m3-meta">{event.venue}</p>
              <p className="m3-meta">{event.fromPricePiasters !== null ? `From ${formatPrice(event.fromPricePiasters)}` : 'Tickets unavailable'}</p>
              <Link className="tk-primary-button m3-link-button" to={`/events/${encodeURIComponent(event.id)}`}>View details</Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
