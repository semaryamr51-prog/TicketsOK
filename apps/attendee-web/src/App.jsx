import React from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import AuthApp from '../../shared/AuthApp.jsx';
import M3Routes from './features/discovery/M3Routes.jsx';
import MyBookings from './features/booking/MyBookings.jsx';
import BookingDetail from './features/booking/BookingDetail.jsx';
import MyTickets from './features/booking/MyTickets.jsx';

export default function App() {
  return <BrowserRouter>
    <AuthApp role="attendee" navigation={
      <nav className="m3-navigation" aria-label="Attendee navigation">
        <NavLink to="/events" className="tk-header-link">Discover events</NavLink>
        <NavLink to="/bookings" className="tk-header-link">My Bookings</NavLink>
        <NavLink to="/tickets" className="tk-header-link">My Tickets</NavLink>
      </nav>
    }>
      <Routes>
        <Route path="/" element={<Navigate to="/events" replace />} />
        <Route path="/events/*" element={<M3Routes />} />
        <Route path="/bookings" element={<MyBookings />} />
        <Route path="/bookings/:bookingId" element={<BookingDetail />} />
        <Route path="/tickets" element={<MyTickets />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthApp>
  </BrowserRouter>;
}
