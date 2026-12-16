import React, { useMemo, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { Alert, ErrorAlert, EventImage, Field, Loading } from '../../components/ui.jsx';
import { TIME_ZONE, fromLocalInput, toLocalInput } from '../../lib/format.js';
import { useOrganizerEvent } from '../../lib/useLoad.js';
import { CATEGORIES, EVENT_LIMITS, validateEventForm } from '../../lib/validation.js';

const EMPTY = { title: '', description: '', category: CATEGORIES[0], startsLocal: '', venue: '', imageUrl: '' };

function Form({ event, navigate }) {
  const { request } = useAuth();
  const editing = Boolean(event);
  const initial = useMemo(() => (event ? {
    title: event.title,
    description: event.description,
    category: event.category,
    startsLocal: toLocalInput(event.startsAt),
    venue: event.venue,
    imageUrl: event.imageUrl,
  } : EMPTY), [event]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const cancelled = editing && event.status === 'cancelled';

  const categories = CATEGORIES.includes(values.category) || !values.category ? CATEGORIES : [values.category, ...CATEGORIES];
  const update = (key) => (input) => setValues((current) => ({ ...current, [key]: input.target.value }));

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    if (busy || cancelled) return;
    setServerError(null);
    const startChanged = !editing || values.startsLocal !== initial.startsLocal;
    const found = validateEventForm(values, { checkStart: startChanged });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const next = {
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category.trim(),
      venue: values.venue.trim(),
      imageUrl: values.imageUrl.trim(),
    };
    if (startChanged) next.startsAt = fromLocalInput(values.startsLocal);

    let body = next;
    if (editing) {
      body = {};
      for (const key of Object.keys(next)) {
        const original = key === 'startsAt' ? null : String(initial[key]).trim();
        if (key === 'startsAt' || next[key] !== original) body[key] = next[key];
      }
      if (Object.keys(body).length === 0) {
        setServerError({ message: 'No changes to save.' });
        return;
      }
    }

    setBusy(true);
    try {
      const saved = editing
        ? await request(`/api/events/${event.id}`, { method: 'PATCH', body })
        : await request('/api/events', { method: 'POST', body });
      navigate(`/events/${saved.id}`);
    } catch (error) {
      setServerError(error);
      setBusy(false);
    }
  }

  const fieldProps = (key) => ({
    id: `org-ev-${key}`,
    className: 'org-input',
    value: values[key],
    onChange: update(key),
    disabled: busy || cancelled,
    'aria-invalid': errors[key] ? 'true' : undefined,
    'aria-describedby': errors[key] ? `org-ev-${key}-error` : undefined,
  });

  return (
    <form className="org-form org-card" onSubmit={submit} noValidate>
      {cancelled && <Alert kind="warning">This event is cancelled and can no longer be edited.</Alert>}
      <Field label="Title" htmlFor="org-ev-title" error={errors.title}>
        <input {...fieldProps('title')} maxLength={EVENT_LIMITS.title} autoComplete="off" />
      </Field>
      <Field label="Description" htmlFor="org-ev-description" error={errors.description}>
        <textarea {...fieldProps('description')} rows={5} maxLength={EVENT_LIMITS.description} />
      </Field>
      <div className="org-form-row">
        <Field label="Category" htmlFor="org-ev-category" error={errors.category}>
          <select {...fieldProps('category')}>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </Field>
        <Field label="Date and time" htmlFor="org-ev-startsLocal" error={errors.startsLocal} hint={`Your time zone: ${TIME_ZONE}`}>
          <input {...fieldProps('startsLocal')} type="datetime-local" />
        </Field>
      </div>
      <Field label="Venue" htmlFor="org-ev-venue" error={errors.venue}>
        <input {...fieldProps('venue')} maxLength={EVENT_LIMITS.venue} autoComplete="off" />
      </Field>
      <Field label="Image URL" htmlFor="org-ev-imageUrl" error={errors.imageUrl} hint="A link starting with http:// or https://">
        <input {...fieldProps('imageUrl')} type="url" inputMode="url" autoComplete="off" />
      </Field>
      {values.imageUrl.trim() && !errors.imageUrl && <EventImage className="org-preview" src={values.imageUrl.trim()} alt="Event preview" />}
      <ErrorAlert error={serverError} title={editing ? 'Could not save changes' : 'Could not create the event'} />
      <div className="org-actions">
        <button type="submit" className="org-btn org-btn-primary" disabled={busy || cancelled}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Create event'}</button>
        <a className="org-btn org-btn-secondary" href={editing ? `#/events/${event.id}` : '#/events'}>Cancel</a>
      </div>
    </form>
  );
}

function EditEvent({ eventId, navigate }) {
  const { status, event, error, reload } = useOrganizerEvent(eventId);
  if (status === 'loading' && !event) return <Loading label="Loading event..." />;
  if (status === 'error' && !event) return <div><ErrorAlert error={error} title="Could not load the event" /><button type="button" className="org-btn org-btn-secondary" onClick={reload}>Try again</button></div>;
  if (!event) return <Alert kind="error">Event not found, or it does not belong to your account. <a href="#/events">Back to my events</a></Alert>;
  return (
    <section>
      <p className="org-back"><a href={`#/events/${event.id}`}>&larr; {event.title}</a></p>
      <div className="org-section-head"><h2>Edit event</h2></div>
      <Form key={event.id} event={event} navigate={navigate} />
    </section>
  );
}

export default function EventForm({ eventId, navigate }) {
  if (eventId) return <EditEvent eventId={eventId} navigate={navigate} />;
  return (
    <section>
      <div className="org-section-head"><h2>Create event</h2></div>
      <Form navigate={navigate} />
    </section>
  );
}
