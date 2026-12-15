import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, ApiError } from '../../../../shared/api.js';
import { buildEventsPath, extractEvents, formatDate, formatPrice, errorMessage } from './eventUtils.js';
import './discovery.css';

export default function EventsDiscover() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [date, setDate] = useState('');
  const [categories, setCategories] = useState(['all']);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest(buildEventsPath({ search, category, date }))
      .then((data) => {
        if (!active) return;
        const list = extractEvents(data);
        setEvents(list);
        setCategories((current) => [...new Set([...current, ...list.map((e) => e.category).filter(Boolean)])]);
      })
      .catch((err) => {
        if (!active) return;
        setEvents([]);
        setError(err instanceof ApiError ? err.message : errorMessage(err, 'Unable to load events.'));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [search, category, date, attempt]);

  const filtered = events;
  const hasFilters = Boolean(query.trim() || date || category !== 'all');

  function resetFilters() {
    setQuery('');
    setSearch('');
    setCategory('all');
    setDate('');
  }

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
            placeholder="Search by title or description"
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
        <div className="tk-field">
          <label className="tk-label" htmlFor="m3-date">Date</label>
          <input
            id="m3-date"
            className="tk-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {hasFilters && (
          <button type="button" className="tk-secondary-button" onClick={resetFilters}>
            Reset filters
          </button>
        )}
      </div>

      {loading && <p className="tk-loading" role="status">Loading events…</p>}
      {error && (
        <div className="tk-error-alert" role="alert">
          {error}{' '}
          <button type="button" className="tk-secondary-button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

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
              {event.fromPricePiasters !== null && <p className="m3-meta">From {formatPrice(event.fromPricePiasters)}</p>}
              <button
                type="button"
                className="tk-primary-button"
                onClick={() => navigate(`/events/${encodeURIComponent(event.id)}`)}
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