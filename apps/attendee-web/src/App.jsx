import React from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import AuthApp from '../../shared/AuthApp.jsx';

export default function App() {
  return <BrowserRouter>
    <AuthApp role="attendee" navigation={
      <nav aria-label="Attendee navigation">
        <NavLink to="/bookings" className="tk-header-link">My Bookings</NavLink>
      </nav>
    }>
      <Routes>
        <Route path="/" element={
          <div className="tk-empty-state"><h2>Attendee workspace</h2><p>Your event discovery features will appear here.</p></div>
        } />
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
