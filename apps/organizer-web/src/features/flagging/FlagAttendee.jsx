import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { NO_SHOW_DETAILS_MAX, buildNoShowFlag, noShowErrorMessage, validateNoShowDetails } from './noShow.js';
import './flagging.css';

export default function FlagAttendee({ eventId, bookingId, attendeeId, attendeeName = '', onFlagged }) {
  const { user, request } = useAuth();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [flag, setFlag] = useState(null);

  if (user?.role !== 'organizer' || !eventId || !attendeeId) return null;
  const who = attendeeName || 'this attendee';
  const fieldId = `fa-details-${bookingId || attendeeId}`;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const problem = validateNoShowDetails(details);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await request('/api/flags', { method: 'POST', body: buildNoShowFlag({ eventId, bookingId, attendeeId, details }) });
      setFlag(result);
      setOpen(false);
      onFlagged?.(result);
    } catch (err) {
      setError(noShowErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (flag) {
    return <p className="fa-box fa-success" role="status">{who} was flagged as a no-show for this event.</p>;
  }

  if (!open) {
    return (
      <div className="fa-row">
        <button type="button" className="fa-btn fa-btn-outline" onClick={() => setOpen(true)}>Flag as no-show</button>
      </div>
    );
  }

  return (
    <form className="fa-box" onSubmit={submit} noValidate aria-label={`Flag ${who} as a no-show`}>
      <p className="fa-title">Flag {who} as a no-show?</p>
      <p className="fa-muted">The server checks that the event has started and that none of this attendee's tickets were checked in. If the rules are not met, the flag is refused.</p>
      <label className="fa-label" htmlFor={fieldId}>Explanation (optional)</label>
      <textarea
        id={fieldId}
        className={`fa-textarea ${error && details.trim().length > NO_SHOW_DETAILS_MAX ? 'fa-invalid' : ''}`}
        rows={2}
        maxLength={NO_SHOW_DETAILS_MAX}
        value={details}
        onChange={(input) => { setDetails(input.target.value); setError(''); }}
      />
      {error && <p className="fa-error" role="alert">{error}</p>}
      <div className="fa-actions">
        <button type="button" className="fa-btn fa-btn-secondary" onClick={() => { setOpen(false); setError(''); }} disabled={busy}>Cancel</button>
        <button type="submit" className="fa-btn fa-btn-danger" disabled={busy}>{busy ? 'Submitting…' : 'Confirm no-show'}</button>
      </div>
    </form>
  );
}
