import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from './auth.jsx';

const box = (size) => ({ width: size, height: size, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 12, boxSizing: 'border-box', border: '1px dashed #c9c4e0', borderRadius: 14, background: '#fff', color: '#5e6a7d', fontSize: 14 });

export default function TicketQR({ ticketCode, size = 176, onStatusChange }) {
  const { request } = useAuth();
  const [state, setState] = useState({ phase: 'loading', payload: '', message: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ticketCode) return undefined;
    let active = true;
    setState({ phase: 'loading', payload: '', message: '' });
    request(`/api/qr/tickets/${encodeURIComponent(ticketCode)}`)
      .then((result) => {
        if (!active) return;
        setState({ phase: 'ready', payload: result.payload, message: '' });
        onStatusChange?.('ready');
      })
      .catch((error) => {
        if (!active) return;
        const unavailable = error.status === 409;
        setState({ phase: unavailable ? 'unavailable' : 'error', payload: '', message: unavailable ? 'This ticket can no longer be used (already used, cancelled, or the event was cancelled).' : error.message });
        onStatusChange?.(unavailable ? 'unavailable' : 'error');
      });
    return () => {
      active = false;
    };
  }, [ticketCode, attempt, request]);

  if (!ticketCode) return null;
  if (state.phase === 'loading') return <div style={box(size)} role="status">Loading QR code...</div>;
  if (state.phase === 'unavailable') return <div style={box(size)} role="status">{state.message}</div>;
  if (state.phase === 'error') {
    return (
      <div style={box(size)} role="alert">
        <span>{state.message}</span>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} style={{ marginTop: 8 }}>Try again</button>
      </div>
    );
  }
  return (
    <figure style={{ margin: 0, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <QRCodeSVG value={state.payload} size={size} level="M" marginSize={2} bgColor="#ffffff" fgColor="#121a32" title={`QR code for ticket ${ticketCode.slice(0, 8)}`} />
      <figcaption style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, color: '#5e6a7d' }}>{ticketCode.slice(0, 8)}...{ticketCode.slice(-6)}</figcaption>
    </figure>
  );
}
