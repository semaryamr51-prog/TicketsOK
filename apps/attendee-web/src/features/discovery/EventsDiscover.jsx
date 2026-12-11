import { useEffect, useMemo, useState } from 'react';
import { apiRequest, ApiError } from '../../../shared/api.js';
import { extractEvents, formatDate, errorMessage } from './eventUtils.js';
import { navigate } from './useHashRoute.js';
import './discovery.css';

export default function EventsDiscover() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest('/api/events')
      .then((data) => {
        if (active) setEvents(extractEvents(data));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load events.'));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(
    () => ['all', ...new Set(events.map((e) => e.category).filter(Boolean))],
    [events]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      const matchCat = category === 'all' || e.category === category;
      const matchQ =
        !q || [e.title, e.venue, e.city, e.description].some((v) => String(v || '').toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [events, query, category]);

  return (
    <section className="m3-page" aria-labelledby="m3-discover-title">
      <header className="m3-page-header">
        <h1 id="m3-discover-title">Discover events</h1>
        <p>Find your next experience and book tickets in seconds.</p>
      </header>

      <div className="m3-filters">
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-search">Search</label>
          <input
            id="m3-search"
            className="tk-input"
            type="search"
            placeholder="Search by title, venue or city"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-category">Category</label>
          <select
            id="m3-category"
            className="tk-input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All categories' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <p className="tk-loading" role="status">Loading events…</p>}
      {error && <div className="tk-error-alert" role="alert">{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className="tk-empty-state">
          <h2>No events found</h2>
          <p>Try adjusting your search or filters.</p>
        </div>
      )}

      <ul className="m3-event-grid">
        {filtered.map((event) => (
          <li key={event.id} className="m3-event-card">
            <div
              className="m3-event-cover"
              style={event.imageUrl ? { backgroundImage: `url(${event.imageUrl})` } : undefined}
              aria-hidden="true"
            />
            <div className="m3-event-body">
              {event.category && <span className="m3-chip">{event.category}</span>}
              <h2>{event.title}</h2>
              <p className="m3-meta">{formatDate(event.startsAt)}</p>
              <p className="m3-meta">{[event.venue, event.city].filter(Boolean).join(' · ')}</p>
              <button
                type="button"
                className="tk-primary-button"
                onClick={() => navigate(`#/events/${encodeURIComponent(event.id)}`)}
              >
                View details
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}