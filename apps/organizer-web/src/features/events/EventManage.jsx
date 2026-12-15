import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { EventFeedback } from '../../../../attendee-web/src/features/feedback/index.js';
import { Alert, ConfirmDialog, ErrorAlert, EventImage, Loading, StatusBadge } from '../../components/ui.jsx';
import { EVENT_STATUS, formatDateTime, statusOf } from '../../lib/format.js';
import { useOrganizerEvent } from '../../lib/useLoad.js';
import TicketTypes from './TicketTypes.jsx';

export default function EventManage({ eventId }) {
  const { request } = useAuth();
  const { status, event, error, reload } = useOrganizerEvent(eventId);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  if (status === 'loading' && !event) return <Loading label="Loading event..." />;
  if (status === 'error' && !event) return <div><ErrorAlert error={error} title="Could not load the event" /><button type="button" className="org-btn org-btn-secondary" onClick={reload}>Try again</button></div>;
  if (!event) return <Alert kind="error">Event not found, or it does not belong to your account. <a href="#/events">Back to my events</a></Alert>;

  const state = statusOf(EVENT_STATUS, event.status);
  const cancelled = event.status === 'cancelled';

  async function cancelEvent() {
    setBusy(true);
    setCancelError(null);
    try {
      await request(`/api/events/${event.id}/cancel`, { method: 'PATCH' });
      setConfirming(false);
      reload();
    } catch (err) {
      setConfirming(false);
      setCancelError(err);
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <p className="org-back"><a href="#/events">&larr; My events</a></p>
      <div className="org-section-head">
        <div>
          <h2>{event.title}</h2>
          <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
        </div>
        <div className="org-actions">
          <a className="org-btn org-btn-primary" href={`#/events/${event.id}/bookings`}>Bookings and check-in</a>
          {!cancelled && <a className="org-btn org-btn-secondary" href={`#/events/${event.id}/edit`}>Edit</a>}
          {!cancelled && <button type="button" className="org-btn org-btn-danger-outline" onClick={() => setConfirming(true)}>Cancel event</button>}
        </div>
      </div>

      {cancelled && <Alert kind="warning">This event is cancelled. Booking and check-in are closed, and existing bookings stay in history.</Alert>}
      <ErrorAlert error={cancelError} title="Could not cancel the event" />

      <div className="org-card org-detail">
        <EventImage className="org-detail-image" src={event.imageUrl} />
        <dl className="org-facts">
          <div><dt>Date and time</dt><dd>{formatDateTime(event.startsAt)}</dd></div>
          <div><dt>Venue</dt><dd>{event.venue}</dd></div>
          <div><dt>Category</dt><dd>{event.category}</dd></div>
          {cancelled && <div><dt>Cancelled at</dt><dd>{formatDateTime(event.cancelledAt)}</dd></div>}
        </dl>
        <p className="org-description">{event.description}</p>
      </div>

      <TicketTypes event={event} onChanged={reload} />

      <EventFeedback eventId={event.id} showFlag={false} />

      {confirming && (
        <ConfirmDialog
          title="Cancel this event?"
          confirmLabel="Cancel event"
          cancelLabel="Keep event"
          danger
          busy={busy}
          onConfirm={cancelEvent}
          onCancel={() => setConfirming(false)}
        >
          <p><strong>{event.title}</strong> will be marked as cancelled. Attendees will no longer be able to book it, and tickets already issued cannot be checked in. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
