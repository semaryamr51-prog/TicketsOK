import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { DETAILS_MAX, ORGANIZER_FLAG_REASONS, feedbackErrorMessage, validateOrganizerFlag } from './feedbackApi.js';
import './feedback.css';

export default function FlagOrganizer({ eventId, organizerId, bookingId, onSubmitted }) {
  const { user, request } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (user?.role !== 'attendee' || !eventId || !organizerId) return null;

  function close() {
    setOpen(false);
    setErrors({});
    setServerError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const problems = validateOrganizerFlag({ reason, details });
    setErrors(problems);
    setServerError('');
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const body = { reportedUserId: String(organizerId), eventId: String(eventId), direction: 'attendee_to_organizer', reason, details: details.trim() };
      if (bookingId) body.bookingId = String(bookingId);
      const flag = await request('/api/flags', { method: 'POST', body });
      setDone(true);
      setOpen(false);
      setReason('');
      setDetails('');
      onSubmitted?.(flag);
    } catch (err) {
      setServerError(feedbackErrorMessage(err, 'flag'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="fb-card fb-flag" aria-labelledby={`fb-flag-${eventId}`}>
      <h3 id={`fb-flag-${eventId}`}>Report the organizer</h3>
      {done ? (
        <p className="fb-alert fb-alert-success" role="status">Your report was submitted. It is recorded as your report to the platform, not as a verified decision.</p>
      ) : !open ? (
        <>
          <p className="fb-muted">Was this event cancelled without notice or misrepresented? You can report the organizer.</p>
          <button type="button" className="fb-btn fb-btn-danger-outline" onClick={() => setOpen(true)}>Report organizer</button>
        </>
      ) : (
        <form className="fb-form" onSubmit={submit} noValidate>
          <fieldset className="fb-fieldset">
            <legend>Reason</legend>
            {ORGANIZER_FLAG_REASONS.map((item) => (
              <label key={item.value} className="fb-radio">
                <input type="radio" name={`fb-flag-reason-${eventId}`} value={item.value} checked={reason === item.value} onChange={() => { setReason(item.value); setErrors((current) => ({ ...current, reason: undefined })); }} />
                <span><strong>{item.label}</strong><small className="fb-muted">{item.hint}</small></span>
              </label>
            ))}
            {errors.reason && <p className="fb-field-error" role="alert">{errors.reason}</p>}
          </fieldset>
          <label className="fb-label" htmlFor={`fb-flag-details-${eventId}`}>What happened? (required)</label>
          <textarea
            id={`fb-flag-details-${eventId}`}
            className={`fb-textarea ${errors.details ? 'fb-invalid' : ''}`}
            rows={4}
            maxLength={DETAILS_MAX}
            value={details}
            onChange={(input) => { setDetails(input.target.value); setErrors((current) => ({ ...current, details: undefined })); }}
            aria-invalid={Boolean(errors.details)}
          />
          <div className="fb-form-foot">
            <small className="fb-muted">{details.trim().length} / {DETAILS_MAX}</small>
          </div>
          {errors.details && <p className="fb-field-error" role="alert">{errors.details}</p>}
          <p className="fb-note">Your report is an allegation from you as an attendee. The platform records it; it is not a verified decision about the organizer.</p>
          {serverError && <p className="fb-alert fb-alert-error" role="alert">{serverError}</p>}
          <div className="fb-actions">
            <button type="button" className="fb-btn fb-btn-secondary" onClick={close} disabled={busy}>Cancel</button>
            <button type="submit" className="fb-btn fb-btn-danger" disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
