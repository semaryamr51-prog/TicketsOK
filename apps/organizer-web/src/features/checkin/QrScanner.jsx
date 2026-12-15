import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { useAuth } from '../../../../shared/auth.jsx';
import { StatusBadge } from '../../components/ui.jsx';
import { checkInErrorMessage, checkInTone } from '../../lib/errors.js';
import { formatDateTime } from '../../lib/format.js';
import { useOrganizerEvents } from '../../lib/useLoad.js';

const REPEAT_WINDOW_MS = 4000;
const MAX_HISTORY = 8;

function cameraProblem(error) {
  if (!error) return '';
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'Camera permission was denied. Allow camera access in your browser settings, or paste the code below.';
  if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return 'No camera was found on this device. Paste the code below instead.';
  if (error.name === 'NotReadableError') return 'The camera is in use by another application.';
  return 'Could not start the camera. Paste the code below instead.';
}

export default function QrScanner() {
  const { request } = useAuth();
  const eventsState = useOrganizerEvents();
  const [eventId, setEventId] = useState('');
  const [phase, setPhase] = useState('idle');
  const [problem, setProblem] = useState('');
  const [pending, setPending] = useState(false);
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [manual, setManual] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(0);
  const cameraGenerationRef = useRef(0);
  const busyRef = useRef(false);
  const lastRef = useRef({ text: '', at: 0 });
  const eventIdRef = useRef('');

  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  const record = useCallback((entry) => {
    const stamped = { ...entry, id: `${Date.now()}-${Math.random()}`, at: new Date().toISOString() };
    setLatest(stamped);
    setHistory((current) => [stamped, ...current].slice(0, MAX_HISTORY));
  }, []);

  const processPayload = useCallback(async (payload) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    try {
      let resolved;
      try {
        resolved = await request('/api/qr/resolve', { method: 'POST', body: { payload } });
      } catch (error) {
        record({ kind: error.code === 'TICKET_ALREADY_USED' ? 'warning' : 'error', title: 'Not accepted', detail: checkInErrorMessage(error) });
        return;
      }
      if (eventIdRef.current && resolved.eventId !== eventIdRef.current) {
        record({ kind: 'error', title: 'Wrong event', detail: 'This ticket is for a different event than the one selected.' });
        return;
      }
      try {
        const result = await request('/api/tickets/check-in', { method: 'POST', body: { ticketCode: resolved.ticketCode } });
        const who = [resolved.attendeeName, resolved.ticketTypeName].filter(Boolean).join(' - ');
        record({ kind: 'success', title: who ? `${who} checked in` : 'Checked in', detail: `Ticket ${result.ticketCode.slice(0, 8)}... is now marked as used.` });
      } catch (error) {
        record({ kind: checkInTone(error), title: error.code === 'TICKET_ALREADY_USED' ? 'Already used' : 'Not accepted', detail: checkInErrorMessage(error) });
      }
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  }, [request, record]);

  const handleDecoded = useCallback((text) => {
    const now = Date.now();
    if (busyRef.current) return;
    if (lastRef.current.text === text && now - lastRef.current.at < REPEAT_WINDOW_MS) return;
    lastRef.current = { text, at: now };
    processPayload(text);
  }, [processPayload]);

  const releaseCamera = useCallback(() => {
    cameraGenerationRef.current += 1;
    lastRef.current = { text: '', at: 0 };
    window.clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stop = useCallback(() => {
    releaseCamera();
    setPhase('idle');
  }, [releaseCamera]);

  useEffect(() => releaseCamera, [releaseCamera]);

  const tick = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      const scale = Math.min(1, 640 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
      if (code?.data) handleDecoded(code.data);
    }
    timerRef.current = window.setTimeout(tick, 180);
  }, [handleDecoded]);

  async function start() {
    releaseCamera();
    const generation = cameraGenerationRef.current;
    setProblem('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('unsupported');
      setProblem('This browser cannot access the camera. Paste the code below instead.');
      return;
    }
    if (window.isSecureContext === false) {
      setPhase('unsupported');
      setProblem('The camera needs a secure page (HTTPS or localhost). Paste the code below instead.');
      return;
    }
    setPhase('starting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const video = videoRef.current;
      if (generation !== cameraGenerationRef.current || !video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      if (generation !== cameraGenerationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      setPhase('scanning');
      timerRef.current = window.setTimeout(tick, 180);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (generation !== cameraGenerationRef.current) return;
      if (streamRef.current === stream) streamRef.current = null;
      if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
      setPhase(error?.name === 'NotAllowedError' ? 'denied' : 'idle');
      setProblem(cameraProblem(error));
    }
  }

  function submitManual(event) {
    event.preventDefault();
    const text = manual.trim();
    if (!text || pending) return;
    processPayload(text);
    setManual('');
  }

  const events = (eventsState.data?.items || []).filter((item) => item.status === 'published');
  const scanning = phase === 'scanning' || phase === 'starting';

  return (
    <section aria-labelledby="org-scan-title">
      <div className="org-section-head">
        <div>
          <h2 id="org-scan-title">Scan QR codes</h2>
          <p className="org-muted">A scan only counts after the server confirms the ticket was marked as used.</p>
        </div>
      </div>

      <div className="org-toolbar">
        <label htmlFor="org-scan-event">Accept tickets for</label>
        <select id="org-scan-event" className="org-input org-input-inline" value={eventId} onChange={(event) => setEventId(event.target.value)}>
          <option value="">All of my events</option>
          {events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </div>

      <div className="org-scanner org-card">
        <div className={`org-viewfinder${scanning ? ' org-viewfinder-on' : ''}`}>
          <video ref={videoRef} muted playsInline aria-label="Camera preview" />
          {!scanning && <p>Camera is off</p>}
          {phase === 'scanning' && <span className="org-scanline" aria-hidden="true" />}
        </div>
        <canvas ref={canvasRef} hidden />
        <div className="org-actions">
          {scanning
            ? <button type="button" className="org-btn org-btn-secondary" onClick={stop}>Stop camera</button>
            : <button type="button" className="org-btn org-btn-primary" onClick={start}>Start camera</button>}
          {pending && <span className="org-muted" role="status">Checking with the server...</span>}
        </div>
        {problem && <p className="org-alert org-alert-warning" role="alert">{problem}</p>}
      </div>

      <form className="org-card org-manual" onSubmit={submitManual}>
        <label htmlFor="org-manual-code">Paste or type a QR code value</label>
        <div className="org-manual-row">
          <input id="org-manual-code" className="org-input" value={manual} onChange={(event) => setManual(event.target.value)} autoComplete="off" spellCheck="false" placeholder="TKOK1...." />
          <button type="submit" className="org-btn org-btn-secondary" disabled={pending || !manual.trim()}>Check in</button>
        </div>
      </form>

      <div aria-live="polite">
        {latest && (
          <div className={`org-result org-result-${latest.kind}`}>
            <strong>{latest.title}</strong>
            <span>{latest.detail}</span>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="org-subsection">
          <h3>Recent scans</h3>
          <ul className="org-history">
            {history.map((entry) => (
              <li key={entry.id}>
                <StatusBadge tone={entry.kind === 'success' ? 'ok' : entry.kind === 'warning' ? 'warn' : 'bad'}>{entry.title}</StatusBadge>
                <span>{entry.detail}</span>
                <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
