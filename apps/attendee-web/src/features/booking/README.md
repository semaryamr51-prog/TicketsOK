# Attendee Booking and My Bookings UI — M3

Phase 2 UI owner: **M3**, branch `feature/m3-attendee`. **Backend owner: M4** (`feature/m4-booking`).

Implement ticket-type selection, quantity, simulated checkout, confirmation, booking history and eligible booking cancellation. Call the M4 booking APIs; do not implement inventory deductions or ticket issuance in the browser. Display insufficient capacity, cancelled events and unauthorized booking errors accurately.

Show the issued ticket records and mount M2's reusable per-ticket QR display component for the QR bonus. M2 owns QR rendering; M4 owns ticket identity and check-in state. This UI remains part of the Attendee app.
