# Booking, Inventory, Tickets and Check-in Backend — M4

Phase 1 owner: **M4**, existing branch `feature/m4-booking`.

Implement `POST /api/bookings`, `GET /api/bookings/my`, `PATCH /api/bookings/{bookingId}/cancel`, `GET /api/organizer/events/{eventId}/bookings`, and `POST /api/tickets/check-in`.

A booking selects one ticket type and integer quantity; simulated checkout creates one confirmed Booking and one Ticket per quantity. Make capacity claims, Booking and Ticket creation atomic and concurrency-safe so parallel final-ticket requests cannot oversell. Cancellation must restore inventory once, reject ineligible/duplicate attempts and invalidate cancelled tickets. Coordinate with M2 over event cancellation and capacity edits.

**Mandatory manual check-in and bonus QR check-in share the same M4 endpoint**. Its contract accepts `ticketCode`; M4 verifies correct organizer, published event, confirmed booking, valid ticket and unused state, and atomically marks it used once. M4 issues unique opaque ticket codes but **does not render, generate, scan or decode QR codes**. M2 owns those QR-specific functions. M4 has no standalone frontend; assist M2/M3 during integration and tests.

The existing router is a placeholder until implemented. See `docs/api-contract/ENDPOINT-OWNERS.md` and `openapi.yaml`.
