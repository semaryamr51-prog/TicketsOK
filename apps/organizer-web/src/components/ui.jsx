import React, { useEffect, useRef } from 'react';

export function Alert({ kind = 'error', title, children }) {
  return (
    <div className={`org-alert org-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {title && <strong>{title}</strong>}
      {children}
    </div>
  );
}

export function ErrorAlert({ error, title }) {
  if (!error) return null;
  const details = Array.isArray(error.details) ? error.details : [];
  return (
    <Alert kind="error" title={title}>
      <span>{error.message}</span>
      {details.length > 0 && <ul>{details.map((item) => <li key={item}>{item}</li>)}</ul>}
    </Alert>
  );
}

export function Loading({ label = 'Loading...' }) {
  return <div className="org-loading" role="status"><span className="org-spinner" aria-hidden="true" />{label}</div>;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="org-empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function StatusBadge({ tone = 'neutral', children }) {
  return <span className={`org-badge org-badge-${tone}`}>{children}</span>;
}

export function Field({ label, htmlFor, error, hint, children }) {
  return (
    <div className={`org-field${error ? ' org-field-invalid' : ''}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <small className="org-hint">{hint}</small>}
      {error && <small className="org-error" id={`${htmlFor}-error`}>{error}</small>}
    </div>
  );
}

export function ConfirmDialog({ title, children, confirmLabel, cancelLabel = 'Go back', busy = false, danger = false, onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);
  return (
    <div className="org-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <div className="org-modal" role="dialog" aria-modal="true" aria-labelledby="org-modal-title">
        <h2 id="org-modal-title">{title}</h2>
        <div className="org-modal-body">{children}</div>
        <div className="org-modal-actions">
          <button type="button" className="org-btn org-btn-secondary" ref={cancelRef} onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={`org-btn ${danger ? 'org-btn-danger' : 'org-btn-primary'}`} onClick={onConfirm} disabled={busy}>{busy ? 'Working...' : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function EventImage({ src, alt = '', className = '' }) {
  const [failed, setFailed] = React.useState(false);
  if (!src || failed) return <div className={`org-image-fallback ${className}`} aria-hidden="true" />;
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}
