import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { formatWhen, summaryErrorMessage } from './feedbackApi.js';
import './feedback.css';

export default function CommentSummary({ eventId }) {
  const { user, request } = useAuth();
  const [state, setState] = useState({ status: 'idle', result: null, error: null });
  const controllerRef = useRef(null);

  useEffect(() => {
    controllerRef.current?.abort();
    setState({ status: 'idle', result: null, error: null });
    return () => controllerRef.current?.abort();
  }, [eventId]);

  async function summarize() {
    if (state.status === 'loading') return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading', result: null, error: null });
    try {
      const result = await request(`/api/events/${encodeURIComponent(eventId)}/comments/summary`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result?.eventId && String(result.eventId) !== String(eventId)) throw Object.assign(new Error('The summary belongs to another event.'), { status: 500 });
      setState({ status: result?.commentCount > 0 && result?.summary ? 'ready' : 'empty', result, error: null });
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return;
      setState({ status: 'error', result: null, error });
    }
  }

  if (user?.role !== 'attendee' || !eventId) return null;

  return (
    <section className="fb-card fb-ai" aria-labelledby={`fb-ai-${eventId}`} aria-busy={state.status === 'loading'}>
      <div className="fb-card-head">
        <h3 id={`fb-ai-${eventId}`}>AI comment summary</h3>
        <button type="button" className="fb-btn fb-btn-primary" onClick={summarize} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? 'Summarizing…' : state.status === 'idle' ? 'Summarize comments' : 'Summarize again'}
        </button>
      </div>
      <p className="fb-muted">A short AI summary of what attendees wrote about this event only.</p>

      {state.status === 'loading' && <p className="fb-loading" role="status"><span className="fb-spinner" aria-hidden="true" />Reading the comments and writing a summary…</p>}
      {state.status === 'empty' && <p className="fb-alert fb-alert-info" role="status">There are no comments for this event yet, so there is nothing to summarize.</p>}
      {state.status === 'error' && (
        <div className="fb-alert fb-alert-error" role="alert">
          {summaryErrorMessage(state.error)}
          <button type="button" className="fb-link" onClick={summarize}>Try again</button>
        </div>
      )}
      {state.status === 'ready' && (
        <div className="fb-ai-result">
          <p>{state.result.summary}</p>
          <small className="fb-muted">
            Based on {state.result.commentCount} {state.result.commentCount === 1 ? 'comment' : 'comments'}
            {state.result.generatedAt ? ` · ${formatWhen(state.result.generatedAt)}` : ''} · AI-generated, may be imperfect.
          </small>
        </div>
      )}
    </section>
  );
}
