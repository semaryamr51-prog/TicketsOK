import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';

export function useEventList(eventId, kind) {
  const { request } = useAuth();
  const [state, setState] = useState({ eventId, kind, status: eventId ? 'loading' : 'idle', items: [], error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!eventId) {
      setState({ eventId, kind, status: 'idle', items: [], error: null });
      return undefined;
    }
    const controller = new AbortController();
    setState({ eventId, kind, status: 'loading', items: [], error: null });
    request(`/api/events/${encodeURIComponent(eventId)}/${kind}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setState({ eventId, kind, status: 'ready', items: Array.isArray(result?.items) ? result.items : [], error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        setState({ eventId, kind, status: 'error', items: [], error });
      });
    return () => controller.abort();
  }, [eventId, kind, request, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = state.eventId === eventId && state.kind === kind
    ? state
    : { status: eventId ? 'loading' : 'idle', items: [], error: null };
  return { status: current.status, items: current.items, error: current.error, reload };
}
