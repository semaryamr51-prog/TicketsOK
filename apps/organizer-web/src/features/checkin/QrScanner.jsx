import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { useAuth } from '../../../../shared/auth.jsx';
import { StatusBadge } from '../../components/ui.jsx';
import { checkInErrorMessage, checkInTone } from '../../lib/errors.js';
import { formatDateTime } from '../../lib/format.js';
import { useOrganizerEvents } from '../../lib/useLoad.js';

const RESULT_DURATION_MS = 3000;
const CLEAR_AFTER_MISSES = 3;
const MAX_HISTORY = 8;
const rejectionTitles = {
  TICKET_ALREADY_USED: 'Already Used',
  INVALID_QR: 'Invalid QR',
  FORBIDDEN: 'Unauthorized',
};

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
  const [feedback, setFeedback] = useState(null);
  const [history, setHistory] = useState([]);
  const [manual, setManual] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(0);
  const cameraGenerationRef = useRef(0);
  const busyRef = useRef(false);
  const lastRef = useRef({ text: '', misses: 0 });
  const eventIdRef = useRef('');

  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  useEffect(() => {
    if (!feedback || feedback.kind === 'pending') return;
    const timer = window.setTimeout(() => setFeedback(null), RESULT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const record = useCallback((entry) => {
    const stamped = { ...entry, id: `${Date.now()}-${Math.random()}`, at: new Date().toISOString() };
    setFeedback(stamped);
    setHistory((current) => [stamped, ...current].slice(0, MAX_HISTORY));
  }, []);

  const processPayload = useCallback(async (payload) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setFeedback({ kind: 'pending', title: 'Checking ticket...' });
    try {
      const resolved = await request('/api/qr/resolve', { method: 'POST', body: { payload } });
      if (eventIdRef.current && resolved.eventId !== eventIdRef.current) {
        record({ kind: 'error', title: 'Wrong event', detail: 'This ticket is for a different event than the one selected.' });
        return;
      }
      const result = await request('/api/tickets/check-in', { method: 'POST', body: { ticketCode: resolved.ticketCode } });
      if (result?.status !== 'used' || result.ticketCode !== resolved.ticketCode) {
        record({ kind: 'error', title: 'Check-in unconfirmed', detail: 'The server did not confirm this ticket was marked as used.' });
        return;
      }
      const who = [resolved.attendeeName, resolved.ticketTypeName].filter(Boolean).join(' - ');
      record({ kind: 'success', title: who ? `${who} checked in` : 'Checked in', detail: `Ticket ${result.ticketCode.slice(0, 8)}... is now marked as used.` });
    } catch (error) {
      record({ kind: checkInTone(error), title: rejectionTitles[error.code] || 'Not accepted', detail: checkInErrorMessage(error) });
    } finally {
      busyRef.current = false;
    }
  }, [request, record]);

  const handleDecoded = useCallback((text) => {
    const last = lastRef.current;
    if (!text) {
      last.misses += 1;
      if (last.misses >= CLEAR_AFTER_MISSES) last.text = '';
      return;
    }
    last.misses = 0;
    if (busyRef.current || last.text === text) return;
    last.text = text;
    processPayload(text);
  }, [processPayload]);

  const releaseCamera = useCallback(() => {
    cameraGenerationRef.current += 1;
    lastRef.current = { text: '', misses: 0 };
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
      handleDecoded(code?.data);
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

  const pending = feedback?.kind === 'pending';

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
          {!scanning && !feedback && <p>Camera is off</p>}
          {phase === 'scanning' && <span className="org-scanline" aria-hidden="true" />}
          <div className="org-scan-feedback" role="status" aria-atomic="true">
            {feedback && (
              <div className={`org-result org-result-${feedback.kind}`}>
                {pending && <span className="org-spinner" aria-hidden="true" />}
                {feedback.kind === 'success' && (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 12l5 5L20 6" />
                  </svg>
                )}
                <strong>{feedback.kind === 'success' ? 'Check-in Successful!' : feedback.title}</strong>
                {feedback.kind === 'error' && <span>{feedback.detail}</span>}
              </div>
            )}
          </div>
        </div>
        <canvas ref={canvasRef} hidden />
        <div className="org-actions">
          {scanning
            ? <button type="button" className="org-btn org-btn-secondary" onClick={stop}>Stop camera</button>
            : <button type="button" className="org-btn org-btn-primary" onClick={start}>Start camera</button>}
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
