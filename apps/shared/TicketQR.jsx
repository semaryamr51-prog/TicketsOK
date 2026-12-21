import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from './auth.jsx';

const box = (size) => ({ width: size, height: size, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 12, boxSizing: 'border-box', border: '1px dashed #c9c4e0', borderRadius: 14, background: '#fff', color: '#5e6a7d', fontSize: 14 });

export default function TicketQR({ ticketCode, size = 176, onStatusChange }) {
  const { request } = useAuth();
  const [state, setState] = useState({ ticketCode, phase: 'loading', payload: '', message: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ticketCode) return undefined;
    const controller = new AbortController();
    setState({ ticketCode, phase: 'loading', payload: '', message: '' });
    request(`/api/qr/tickets/${encodeURIComponent(ticketCode)}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (typeof result?.payload !== 'string' || !result.payload.trim()) throw new Error('The server returned an invalid QR code. Please try again.');
        if (result.ticketCode && result.ticketCode !== ticketCode) throw new Error('The server returned a QR code for another ticket. Please try again.');
        setState({ ticketCode, phase: 'ready', payload: result.payload, message: '' });
        onStatusChange?.('ready');
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        const unavailable = error.status === 409;
        setState({ ticketCode, phase: unavailable ? 'unavailable' : 'error', payload: '', message: unavailable ? 'This ticket can no longer be used (already used, cancelled, or the event was cancelled).' : error.message || 'Could not load this QR code. Please try again.' });
        onStatusChange?.(unavailable ? 'unavailable' : 'error');
      });
    return () => controller.abort();
  }, [ticketCode, attempt, request]);

  if (!ticketCode) return null;
  const current = state.ticketCode === ticketCode ? state : { phase: 'loading', payload: '', message: '' };
  if (current.phase === 'loading') return <div style={box(size)} role="status">Loading QR code...</div>;
  if (current.phase === 'unavailable') return <div style={box(size)} role="status">{current.message}</div>;
  if (current.phase === 'error') {
    return (
      <div style={box(size)} role="alert">
        <span>{current.message}</span>
        <button type="button" onClick={() => setAttempt((value) => value + 1)} style={{ marginTop: 8 }}>Try again</button>
      </div>
    );
  }
  return (
    <figure style={{ margin: 0, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <QRCodeSVG value={current.payload} size={size} level="M" marginSize={2} bgColor="#ffffff" fgColor="#121a32" title={`QR code for ticket ${ticketCode.slice(0, 8)}`} />
      <figcaption style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, color: '#5e6a7d' }}>{ticketCode.slice(0, 8)}...{ticketCode.slice(-6)}</figcaption>
    </figure>
  );
}
