# Organizer Booking List, Manual Check-in and QR Scanner — M2 UI

Phase 2 owner: **M2**, branch `feature/m2-organizer`.

Display bookings and attendee lists returned by M4's `GET /api/organizer/events/{eventId}/bookings`. **Manual Mark as Used is mandatory**: select an individual ticket and submit its `ticketCode` to M4's `POST /api/tickets/check-in`, then display the authoritative result.

**QR scanning is a selected bonus**, owned by M2. Decode and verify the M2 QR reference, resolve the M4-issued ticketCode, call the same check-in API, and show success only after M4 confirms the ticket became used. Reject invalid/used/cancelled results visibly. M4 owns ticket state and authorization, not this UI.
