import React, { useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { ErrorAlert, EmptyState, Field } from '../../components/ui.jsx';
import { formatPrice, piastersToEgp } from '../../lib/format.js';
import { validateTicketTypeForm } from '../../lib/validation.js';

const toForm = (type) => ({ name: type.name, price: piastersToEgp(type.pricePiasters), capacity: String(type.capacity) });

function TypeFields({ idPrefix, values, errors, busy, onChange }) {
  const bind = (key) => ({
    id: `${idPrefix}-${key}`,
    className: 'org-input',
    value: values[key],
    disabled: busy,
    onChange: (event) => onChange({ ...values, [key]: event.target.value }),
    'aria-invalid': errors[key] ? 'true' : undefined,
    'aria-describedby': errors[key] ? `${idPrefix}-${key}-error` : undefined,
  });
  return (
    <div className="org-form-row org-form-row-3">
      <Field label="Name" htmlFor={`${idPrefix}-name`} error={errors.name}><input {...bind('name')} maxLength={80} autoComplete="off" /></Field>
      <Field label="Price (EGP)" htmlFor={`${idPrefix}-price`} error={errors.price}><input {...bind('price')} inputMode="decimal" autoComplete="off" /></Field>
      <Field label="Capacity" htmlFor={`${idPrefix}-capacity`} error={errors.capacity}><input {...bind('capacity')} inputMode="numeric" autoComplete="off" /></Field>
    </div>
  );
}

function TypeItem({ eventId, type, disabled, onChanged }) {
  const { request } = useAuth();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState(() => toForm(type));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  function open() {
    setValues(toForm(type));
    setErrors({});
    setServerError(null);
    setEditing(true);
  }

  async function save(submitEvent) {
    submitEvent.preventDefault();
    if (busy) return;
    setServerError(null);
    const { errors: found, value } = validateTicketTypeForm(values, { soldCount: type.soldCount });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const body = {};
    if (value.name !== type.name) body.name = value.name;
    if (value.pricePiasters !== type.pricePiasters) body.pricePiasters = value.pricePiasters;
    if (value.capacity !== type.capacity) body.capacity = value.capacity;
    if (Object.keys(body).length === 0) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await request(`/api/events/${eventId}/ticket-types/${type.id}`, { method: 'PATCH', body });
      setEditing(false);
      onChanged();
    } catch (error) {
      setServerError(error);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <li className="org-card org-type">
        <form onSubmit={save} noValidate>
          <TypeFields idPrefix={`org-tt-${type.id}`} values={values} errors={errors} busy={busy} onChange={setValues} />
          <ErrorAlert error={serverError} title="Could not update the ticket type" />
          <div className="org-actions">
            <button type="submit" className="org-btn org-btn-primary org-btn-small" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
            <button type="button" className="org-btn org-btn-secondary org-btn-small" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="org-card org-type">
      <div className="org-type-main">
        <h4>{type.name}</h4>
        <p className="org-meta">{formatPrice(type.pricePiasters)}</p>
      </div>
      <dl className="org-stats">
        <div><dt>Capacity</dt><dd>{type.capacity}</dd></div>
        <div><dt>Allocated</dt><dd>{type.soldCount}</dd></div>
        <div><dt>Remaining</dt><dd>{type.available}</dd></div>
      </dl>
      {!disabled && <button type="button" className="org-btn org-btn-secondary org-btn-small" onClick={open}>Edit</button>}
    </li>
  );
}

export default function TicketTypes({ event, onChanged }) {
  const { request } = useAuth();
  const disabled = event.status === 'cancelled';
  const [values, setValues] = useState({ name: '', price: '', capacity: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function add(submitEvent) {
    submitEvent.preventDefault();
    if (busy) return;
    setServerError(null);
    const { errors: found, value } = validateTicketTypeForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await request(`/api/events/${event.id}/ticket-types`, { method: 'POST', body: value });
      setValues({ name: '', price: '', capacity: '' });
      setOpen(false);
      onChanged();
    } catch (error) {
      setServerError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="org-subsection" aria-labelledby="org-types-title">
      <div className="org-section-head">
        <h3 id="org-types-title">Ticket types</h3>
        {!disabled && !open && <button type="button" className="org-btn org-btn-primary org-btn-small" onClick={() => setOpen(true)}>Add ticket type</button>}
      </div>
      <p className="org-muted">Remaining counts are for display only. The server decides stock when someone books.</p>

      {open && !disabled && (
        <form className="org-card" onSubmit={add} noValidate>
          <TypeFields idPrefix="org-tt-new" values={values} errors={errors} busy={busy} onChange={setValues} />
          <ErrorAlert error={serverError} title="Could not add the ticket type" />
          <div className="org-actions">
            <button type="submit" className="org-btn org-btn-primary org-btn-small" disabled={busy}>{busy ? 'Adding...' : 'Add'}</button>
            <button type="button" className="org-btn org-btn-secondary org-btn-small" disabled={busy} onClick={() => { setOpen(false); setErrors({}); setServerError(null); }}>Cancel</button>
          </div>
        </form>
      )}

      {event.ticketTypes.length === 0 && !open && (
        <EmptyState title="No ticket types yet">{disabled ? 'This event is cancelled.' : 'Add at least one ticket type so attendees can book.'}</EmptyState>
      )}
      {event.ticketTypes.length > 0 && (
        <ul className="org-list">
          {event.ticketTypes.map((type) => <TypeItem key={type.id} eventId={event.id} type={type} disabled={disabled} onChanged={onChanged} />)}
        </ul>
      )}
    </section>
  );
}
