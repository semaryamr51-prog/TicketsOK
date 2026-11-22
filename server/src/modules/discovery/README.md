# Event Discovery Backend — M3

Phase 1 owner: **M3**, branch `feature/m3-attendee`.

Implement `GET /api/events` with keyword search and category/date filters and `GET /api/events/{eventId}` with ticket-type details. Reuse M1's Event/TicketType models and data created by M2. Keep returned status values consistent with the current model (`published`/`cancelled`). Displayed ticket availability is not a checkout guarantee; M4 must validate stock in its backend.

M3 does not own the booking, QR, ratings or comments backend. Phase 2 M3 owns the Attendee application and booking UI; use M2's QR display component in the ticket view.

The existing router is a placeholder until its owner implements it. API definitions: `docs/api-contract/openapi.yaml`.
