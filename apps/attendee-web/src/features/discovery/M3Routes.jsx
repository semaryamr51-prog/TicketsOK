import EventsDiscover from './EventsDiscover.jsx';
import EventDetails from './EventDetails.jsx';
import TicketCheckout from '../booking/TicketCheckout.jsx';
import { useHashRoute, matchM3Route } from './useHashRoute.js';

/**
 * Usage inside App.jsx (rendered within <AuthApp role="attendee">):
 *
 *   import M3Routes from './features/discovery/M3Routes.jsx';
 *   import { useHashRoute, matchM3Route } from './features/discovery/useHashRoute.js';
 *
 *   const hash = useHashRoute();
 *   const m3 = matchM3Route(hash);
 *   return (
 *     <AuthApp role="attendee">
 *       {m3 ? <M3Routes /> : /* M4 routes: #/bookings, #/bookings/:id, #/tickets *\/ null}
 *     </AuthApp>
 *   );
 *
 * Note: useHashRoute must be called in a component rendered OUTSIDE or INSIDE AuthApp,
 * it only needs window access.
 */
export default function M3Routes() {
  const hash = useHashRoute();
  const route = matchM3Route(hash);

  if (!route) return null;
  if (route.name === 'details') return <EventDetails key={route.eventId} eventId={route.eventId} />;
  if (route.name === 'checkout') return <TicketCheckout key={route.eventId} eventId={route.eventId} />;
  return <EventsDiscover />;
}