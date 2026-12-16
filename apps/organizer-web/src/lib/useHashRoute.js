import { useCallback, useEffect, useState } from 'react';

const read = () => window.location.hash.replace(/^#/, '') || '/events';

export function useHashRoute() {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const onChange = () => setPath(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((to) => {
    window.location.hash = to;
  }, []);
  return { path, navigate };
}

export function matchRoute(path) {
  const parts = path.split('?')[0].split('/').filter(Boolean);
  if (parts.length === 0 || (parts[0] === 'events' && parts.length === 1)) return { name: 'list' };
  if (parts[0] === 'scan' && parts.length === 1) return { name: 'scan' };
  if (parts[0] === 'events' && parts[1] === 'new' && parts.length === 2) return { name: 'create' };
  if (parts[0] === 'events' && parts.length === 2) return { name: 'manage', eventId: parts[1] };
  if (parts[0] === 'events' && parts.length === 3 && parts[2] === 'edit') return { name: 'edit', eventId: parts[1] };
  if (parts[0] === 'events' && parts.length === 3 && parts[2] === 'bookings') return { name: 'bookings', eventId: parts[1] };
  return { name: 'notFound' };
}
