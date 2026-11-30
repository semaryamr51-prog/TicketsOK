# Shared API Contract — Endpoint Ownership

The endpoints below are the agreed implementation paths for Tickets OK. The course brief specifies product behavior, not URL names. The shared backend serves the separate Organizer and Attendee applications.

## Backend ownership (Phase 1)

| Owner | Method | Endpoint | Authorization / purpose |
|---|---|---|---|
| M1 | POST | `/api/auth/register` | Public; register with `organizer` or `attendee` role |
| M1 | POST | `/api/auth/login` | Public; obtain access token |
| M1 | GET | `/api/auth/me` | Authenticated; current user |
| M1 | GET | `/api/health` | Public; basic server health |
| M2 | POST | `/api/events` | Organizer; create event |
| M2 | PATCH | `/api/events/{eventId}` | Event owner; edit event |
| M2 | PATCH | `/api/events/{eventId}/cancel` | Event owner; cancel event |
| M2 | POST | `/api/events/{eventId}/ticket-types` | Event owner; define ticket types |
| M2 | PATCH | `/api/events/{eventId}/ticket-types/{ticketTypeId}` | Event owner; edit name, price or safe capacity |
| M2 | GET | `/api/qr/tickets/{ticketCode}` | Attendee; signed payload for own eligible ticket |
| M2 | POST | `/api/qr/resolve` | Event owner; verify payload without marking ticket used |
| M2 | GET | `/api/organizer/events` | Organizer; list own events |
| M3 | GET | `/api/events` | Public; list/search/filter visible events |
| M3 | GET | `/api/events/{eventId}` | Public; event details and ticket types |
| M4 | POST | `/api/bookings` | Attendee; simulated checkout and atomic stock allocation |
| M4 | GET | `/api/bookings/my` | Attendee; own booking history and tickets |
| M4 | PATCH | `/api/bookings/{bookingId}/cancel` | Booking owner; eligible cancellation |
| M4 | GET | `/api/organizer/events/{eventId}/bookings` | Event owner; bookings, attendee list, ticket status/code |
| M4 | POST | `/api/tickets/check-in` | Event owner; one-time ticket use, manual or QR |
| M5 | GET | `/api/events/{eventId}/ratings` | Public; event ratings |
| M5 | POST | `/api/events/{eventId}/ratings` | Attendee; submit rating |
| M5 | GET | `/api/events/{eventId}/comments` | Public; event comments |
| M5 | POST | `/api/events/{eventId}/comments` | Attendee; add comment |
| M5 | POST | `/api/flags` | Organizer or attendee; direction-specific checks |
| M5 | GET | `/api/events/{eventId}/comments/summary` | Attendee; AI summary of this event's comments only |

**QR responsibility (M2):** QR encoding, display, scanning and payload verification are M2-owned services/components. They do not require a second check-in endpoint. M2 decodes a ticket-specific opaque reference and submits the corresponding `ticketCode` to M4's `POST /api/tickets/check-in`. M4 alone authorizes the event owner and changes the ticket state. The payload generation and verification routes above are documented in the OpenAPI contract.

**Manual check-in (required):** M2's Organizer attendee list obtains the individual `ticketCode` from the M4-owned event booking response and calls the same check-in endpoint. QR scanning is a separate selected bonus (+5%), not a prerequisite for manual check-in.

## Canonical data contract

- Model IDs are MongoDB ObjectIds serialized as strings (`id`, `eventId`, `ticketTypeId`, `bookingId`). `Ticket.ticketCode` is a separate unique opaque random reference issued by M4; it is **not** an ObjectId.
- Event status uses the existing model values `published` and `cancelled`; booking status is `confirmed` or `cancelled`; ticket status is `issued`, `used` or `void`.
- Each booking has exactly one ticket type and a positive integer quantity (current model maximum: 20). Successful checkout creates one Booking and that quantity of distinct Ticket records.
- Ticket price uses integer `pricePiasters`; `capacity` is organizer-defined and `soldCount` is the currently allocated, not-cancelled quantity. `available = capacity - soldCount`.
- All timestamps are ISO 8601 UTC, including the existing `startsAt` event field. No-show eligibility begins at `startsAt`, subject to ownership, confirmed booking and check-in checks.
- `Authorization: Bearer <token>` identifies the actor. Never accept client-provided organizer/attendee IDs as proof of ownership or use client-provided totals as the source of price.
- Standard errors follow `{"error":{"code":"...","message":"...","details":[]}}`; generally 400 invalid input, 401 unauthenticated, 403 forbidden, 404 unknown resource, 409 stock/state conflict. See `openapi.yaml` for payloads.

## Cross-module invariants

1. **Inventory (M4):** backend conditional/transaction-safe allocation enforces `0 <= soldCount <= capacity` even for simultaneous bookings. Booking, inventory and ticket issuance complete atomically. Failed checkout creates no usable tickets or inventory changes.
2. **Capacity edits (M2 + M4):** organizer updates cannot lower capacity below live allocations. Concurrent edits and bookings must be coordinated using the same database-safe inventory policy.
3. **Booking cancellation (M4):** only the booking owner can cancel a confirmed booking with no used tickets. Cancellation is generally blocked after event start, except record cleanup for an organizer-cancelled event. Inventory is restored exactly once; affected tickets cannot check in.
4. **Event cancellation (M2 + M4):** cancelled events cannot accept checkout or check-in; prior bookings remain in history. Booking and event cancellation must be serialized/otherwise coordinated so that a newly confirmed valid booking cannot bypass cancellation.
5. **One-time check-in (M4):** whether invoked by manual UI or QR scanner, the same endpoint validates actor/event ownership, event status, booking status, ticket association and unused state, then performs a single atomic `issued -> used` transition.
6. **Flags (M5):** attendee reports use `cancelled_without_notice` or `misrepresented_event` and are recorded as claims, not automatically verified facts. For organizer `no_show` reports, the event must not be cancelled, the organizer must own it, the event must have started, the attendee must have a genuine uncancelled booking, and **none of that attendee's tickets across any non-cancelled booking for the same event** may have been checked in.
7. **AI (M5):** the summary covers only stored comments associated with the requested event; an empty comment list produces an empty state and provider failures are handled without exposing API credentials.

## Frontend ownership (Phase 2)

M1 owns auth interfaces in both apps. M2 owns Organizer pages, attendee lists, manual check-in, QR scanner and QR display component. M3 owns the Attendee app, booking, checkout, booking history and cancellation UI, and hosts M2's QR component. M4 has no standalone frontend; it supports integration and testing. M5 owns reusable ratings, comments, flagging and AI-summary views hosted in the appropriate apps.

## Change control

M1 maintains canonical models and OpenAPI documentation. Feature owners implement only their own APIs and propose contract changes before modifying shared fields or routes. The OpenAPI specification describes request and response contracts.

Existing GitHub branches: `feature/m1-foundation`, `feature/m2-organizer`, `feature/m3-attendee`, `feature/m4-booking`, `feature/m5-feedback-ai`. PRs target `integration`. The M4 branch is intentionally named `feature/m4-booking` in the current GitHub repository.
