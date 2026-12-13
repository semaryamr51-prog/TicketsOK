import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';

export function useEventList(eventId, kind) {
  const { request } = useAuth();
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!eventId) return undefined;
    const controller = new AbortController();
    setState((current) => ({ ...current, status: 'loading', error: null }));
    request(`/api/events/${encodeURIComponent(eventId)}/${kind}`, { signal: controller.signal })
      .then((result) => setState({ status: 'ready', items: Array.isArray(result?.items) ? result.items : [], error: null }))
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setState({ status: 'error', items: [], error });
      });
    return () => controller.abort();
  }, [eventId, kind, request, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { ...state, reload };
}
