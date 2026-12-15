import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../../shared/auth.jsx';
import { fetchMyBookingsWithEvents } from './api.js';

export function useBookings(refreshKey) {
  const { request } = useAuth();
  const [state, setState] = useState({ refreshKey, status: 'loading', bookings: [], error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ refreshKey, status: 'loading', bookings: [], error: null });
    fetchMyBookingsWithEvents(request, { signal: controller.signal })
      .then((bookings) => {
        if (controller.signal.aborted) return;
        setState({ refreshKey, status: 'ready', bookings, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        setState({ refreshKey, status: 'error', bookings: [], error });
      });
    return () => controller.abort();
  }, [request, version, refreshKey]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = state.refreshKey === refreshKey ? state : { status: 'loading', bookings: [], error: null };
  return { status: current.status, bookings: current.bookings, error: current.error, reload };
}
