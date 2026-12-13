import { useHashRoute } from './useHashRoute.js';
import { matchM4Route } from './matchM4Route.js';
import MyBookings from './MyBookings.jsx';
import BookingDetail from './BookingDetail.jsx';
import MyTickets from './MyTickets.jsx';

export default function M4Routes({ onSessionExpired }) {
  const hash = useHashRoute();
  const route = matchM4Route(hash);
  if (!route) return null;
  if (route.name === 'bookings') return <MyBookings onSessionExpired={onSessionExpired} />;
  if (route.name === 'tickets') return <MyTickets onSessionExpired={onSessionExpired} />;
  if (route.name === 'booking') return <BookingDetail key={route.bookingId} bookingId={route.bookingId} onSessionExpired={onSessionExpired} />;
  return null;
}
