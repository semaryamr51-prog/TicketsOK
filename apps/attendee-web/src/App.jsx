import React from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import AuthApp from '../../shared/AuthApp.jsx';
import M3Routes from './features/discovery/M3Routes.jsx';

export default function App() {
  return <BrowserRouter>
    <AuthApp role="attendee" navigation={
      <nav className="m3-navigation" aria-label="Attendee navigation">
        <NavLink to="/events" className="tk-header-link">Discover events</NavLink>
        <NavLink to="/bookings" className="tk-header-link">My Bookings</NavLink>
      </nav>
    }>
      <Routes>
        <Route path="/" element={<Navigate to="/events" replace />} />
        <Route path="/events/*" element={<M3Routes />} />
        <Route path="/bookings" element={
          <div className="tk-empty-state"><h2>My Bookings</h2><p>Your booking history will appear here.</p></div>
        } />
        <Route path="/bookings/:bookingId" element={
          <div className="tk-empty-state"><h2>Booking Details</h2><p>Your booking details will appear here.</p></div>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthApp>
  </BrowserRouter>;
}
