import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import EventsDiscover from './EventsDiscover.jsx';
import EventDetails from './EventDetails.jsx';
import TicketCheckout from '../booking/TicketCheckout.jsx';

export default function M3Routes() {
  return <Routes>
    <Route index element={<EventsDiscover />} />
    <Route path=":eventId" element={<EventDetails />} />
    <Route path=":eventId/checkout" element={<TicketCheckout />} />
    <Route path="*" element={<Navigate to="/events" replace />} />
  </Routes>;
}
