# Booking, inventory and check-in

- `POST /api/bookings`: attendee simulated checkout; one ticket type, quantity 1–20 and `simulatedCheckoutAccepted: true`.
- `GET /api/bookings/my`: authenticated attendee's booking history and tickets.
- `PATCH /api/bookings/:bookingId/cancel`: eligible owner cancellation.
- `GET /api/organizer/events/:eventId/bookings`: event owner's bookings, attendees and individual ticket states/codes.
- `POST /api/tickets/check-in`: event owner submits a `ticketCode` for one-time use.

MongoDB must support transactions, using a replica set or Atlas cluster. Checkout conditionally reserves capacity, creates a confirmed booking at the database price and issues one unique opaque ticket code per unit in one transaction. Event writes coordinate checkout and check-in with organizer cancellation.

Cancellation requires a confirmed booking owned by the attendee with all tickets still issued. It is blocked after event start unless the event is cancelled. The transaction voids tickets, changes booking status and restores inventory exactly once. Failed or competing cancellation cannot partially restore inventory.

Check-in verifies event ownership, published event status, a matching confirmed booking and an issued ticket before atomically changing it to used. Manual and QR flows share this operation. QR generation and resolution are separate from check-in and do not change ticket state.

Run `npm test` from the repository root. Integration tests start disposable local MongoDB replica sets and ignore configured application/test database URIs. The first run may download a MongoDB binary.
