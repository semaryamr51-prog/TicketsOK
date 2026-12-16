import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../shared/auth.jsx';

export function useLoad(loader, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, status: 'loading', error: null }));
    loader()
      .then((data) => active && setState({ status: 'ready', data, error: null }))
      .catch((error) => active && setState((current) => ({ status: 'error', data: current.data, error })));
    return () => {
      active = false;
    };
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}

export function useOrganizerEvents() {
  const { request } = useAuth();
  return useLoad(() => request('/api/organizer/events'), [request]);
}

export function useOrganizerEvent(eventId) {
  const result = useOrganizerEvents();
  const event = result.data?.items?.find((item) => item.id === eventId) ?? null;
  return { ...result, event };
}
