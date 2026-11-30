# Organizer events and ticket types

Organizer authentication is required for event creation, listing, editing, cancellation and ticket-type configuration. Only the owning organizer may manage an existing event.

- `POST /api/events` creates a published event.
- `GET /api/organizer/events` lists the organizer's events and ticket types.
- `PATCH /api/events/:eventId` edits event fields, excluding status and inventory.
- `PATCH /api/events/:eventId/cancel` cancels a published event; repeated cancellation returns 409.
- `POST /api/events/:eventId/ticket-types` creates a ticket type.
- `PATCH /api/events/:eventId/ticket-types/:ticketTypeId` edits its name, price or capacity.

Cancelled events cannot be edited or accept ticket-type changes. Ticket-type writes use transactions coordinated with event cancellation and checkout. Capacity cannot fall below `soldCount`, including during simultaneous checkout. Prices are integer piasters; capacity may be zero.

Event cancellation preserves booking history. Published-event checks in checkout, QR generation and authoritative check-in make tickets for cancelled events unusable. Eligible attendee cancellation remains available for inventory restoration and record cleanup.

`GET /api/qr/tickets/:ticketCode` returns a signed ticket payload only to the owning attendee for an issued ticket in a confirmed booking at a published event. `POST /api/qr/resolve` verifies the signature and requires the event organizer. Resolution returns ticket/event state without checking the ticket in. Manual and QR flows both use `POST /api/tickets/check-in` for the authoritative one-time transition.

QR signatures use `QR_SECRET` when configured and otherwise derive a separate signing key from `JWT_SECRET`. Payloads contain a version, opaque ticket code and signature; they contain no attendee credentials.
