import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { useEventList } from './useEventList.js';
import { COMMENT_MAX, feedbackErrorMessage, formatWhen, newestFirst, validateComment } from './feedbackApi.js';
import './feedback.css';

export default function CommentsPanel({ eventId, onChange }) {
  const { user, request } = useAuth();
  const comments = useEventList(eventId, 'comments');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const canComment = user?.role === 'attendee' && Boolean(eventId);
  const length = text.trim().length;

  async function submit(event) {
    event.preventDefault();
    if (busy || !canComment) return;
    const problem = validateComment(text);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await request(`/api/events/${encodeURIComponent(eventId)}/comments`, { method: 'POST', body: { text: text.trim() } });
      setText('');
      setSaved(true);
      comments.reload();
      onChange?.();
    } catch (err) {
      setError(feedbackErrorMessage(err, 'comment'));
    } finally {
      setBusy(false);
    }
  }

  const list = newestFirst(comments.items);

  return (
    <section className="fb-card" aria-labelledby={`fb-comments-${eventId}`}>
      <h3 id={`fb-comments-${eventId}`}>Comments {comments.status === 'ready' && <span className="fb-count">{list.length}</span>}</h3>

      {canComment && (
        <form className="fb-form" onSubmit={submit} noValidate>
          <label className="fb-label" htmlFor={`fb-comment-text-${eventId}`}>Add a comment</label>
          <textarea
            id={`fb-comment-text-${eventId}`}
            className={`fb-textarea ${error ? 'fb-invalid' : ''}`}
            rows={3}
            maxLength={COMMENT_MAX}
            value={text}
            placeholder="Share your experience with other attendees"
            onChange={(input) => { setText(input.target.value); setError(''); setSaved(false); }}
            aria-invalid={Boolean(error)}
            aria-describedby={`fb-comment-help-${eventId}`}
          />
          <div className="fb-form-foot">
            <small id={`fb-comment-help-${eventId}`} className={length > COMMENT_MAX ? 'fb-field-error' : 'fb-muted'}>{length} / {COMMENT_MAX}</small>
            <button type="submit" className="fb-btn fb-btn-primary" disabled={busy}>{busy ? 'Posting…' : 'Post comment'}</button>
          </div>
          {error && <p className="fb-field-error" role="alert">{error}</p>}
          {saved && <p className="fb-alert fb-alert-success" role="status">Your comment was posted.</p>}
        </form>
      )}

      {comments.status === 'loading' && list.length === 0 && <p className="fb-muted" role="status">Loading comments…</p>}
      {comments.status === 'error' && (
        <div className="fb-alert fb-alert-error" role="alert">
          {feedbackErrorMessage(comments.error, 'load')}
          <button type="button" className="fb-link" onClick={comments.reload}>Try again</button>
        </div>
      )}
      {comments.status === 'ready' && list.length === 0 && <p className="fb-muted">No comments yet.</p>}
      {list.length > 0 && (
        <ul className="fb-comment-list">
          {list.map((comment) => (
            <li key={comment.id} className="fb-comment">
              <p className="fb-comment-text">{comment.text}</p>
              <small className="fb-muted">
                {String(comment.attendeeId) === String(user?.id) ? 'You' : 'Attendee'}{comment.createdAt ? ` · ${formatWhen(comment.createdAt)}` : ''}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
