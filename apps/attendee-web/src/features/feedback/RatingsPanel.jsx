import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { useEventList } from './useEventList.js';
import { feedbackErrorMessage, findOwnRating, ratingStats, validateScore } from './feedbackApi.js';
import './feedback.css';

function Stars({ value, label }) {
  const rounded = Math.round(value);
  return (
    <span className="fb-stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => <span key={star} aria-hidden="true" className={star <= rounded ? 'fb-star-on' : 'fb-star-off'}>★</span>)}
    </span>
  );
}

export default function RatingsPanel({ eventId, onChange }) {
  const { user, request } = useAuth();
  const ratings = useEventList(eventId, 'ratings');
  const [score, setScore] = useState(0);
  const [hover, setHover] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const stats = ratingStats(ratings.items);
  const own = findOwnRating(ratings.items, user?.id);
  const canRate = user?.role === 'attendee' && ratings.status === 'ready' && !own;

  async function submit(event) {
    event.preventDefault();
    if (busy || !canRate) return;
    const problem = validateScore(score);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await request(`/api/events/${encodeURIComponent(eventId)}/ratings`, { method: 'POST', body: { score } });
      setSaved(true);
      setScore(0);
      ratings.reload();
      onChange?.();
    } catch (err) {
      setError(feedbackErrorMessage(err, 'rating'));
      if (err.status === 409) ratings.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="fb-card" aria-labelledby={`fb-ratings-${eventId}`}>
      <h3 id={`fb-ratings-${eventId}`}>Ratings</h3>

      {ratings.status === 'loading' && ratings.items.length === 0 && <p className="fb-muted" role="status">Loading ratings…</p>}
      {ratings.status === 'error' && (
        <div className="fb-alert fb-alert-error" role="alert">
          {feedbackErrorMessage(ratings.error, 'load')}
          <button type="button" className="fb-link" onClick={ratings.reload}>Try again</button>
        </div>
      )}
      {ratings.status === 'ready' && stats.count === 0 && <p className="fb-muted">No ratings yet.{user?.role === 'attendee' && ' Be the first to rate this event.'}</p>}
      {stats.count > 0 && (
        <div className="fb-summary-row">
          <strong className="fb-average">{stats.average.toFixed(1)}</strong>
          <Stars value={stats.average} label={`Average rating ${stats.average.toFixed(1)} out of 5`} />
          <span className="fb-muted">{stats.count} {stats.count === 1 ? 'rating' : 'ratings'}</span>
        </div>
      )}

      {own && <p className="fb-alert fb-alert-success" role="status">You rated this event {own.score} out of 5. Each attendee can rate an event once.</p>}
      {saved && !own && <p className="fb-alert fb-alert-success" role="status">Thank you, your rating was saved.</p>}

      {canRate && (
        <form className="fb-form" onSubmit={submit} noValidate>
          <fieldset className="fb-fieldset">
            <legend>Your rating</legend>
            <div className="fb-star-picker" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((star) => (
                <label key={star} className={`fb-star-option ${star <= (hover || score) ? 'fb-star-active' : ''}`} onMouseEnter={() => setHover(star)}>
                  <input type="radio" name={`fb-score-${eventId}`} value={star} checked={score === star} onChange={() => { setScore(star); setError(''); }} aria-describedby={error ? `fb-score-error-${eventId}` : undefined} />
                  <span aria-hidden="true">★</span>
                  <span className="fb-sr">{star} {star === 1 ? 'star' : 'stars'}</span>
                </label>
              ))}
            </div>
            {error && <p className="fb-field-error" id={`fb-score-error-${eventId}`} role="alert">{error}</p>}
          </fieldset>
          <button type="submit" className="fb-btn fb-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Submit rating'}</button>
        </form>
      )}
    </section>
  );
}
