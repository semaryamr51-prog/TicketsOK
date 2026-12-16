# Tickets OK — Team Handoff and Development Sequence

Five members. One GitHub repository. Two separate web applications (Organizer and Attendee) with a shared Express/MongoDB backend. The course requirements and selected bonuses are documented in the root `README.md` and the approved team implementation plan.

The phases below record the development sequence and ownership. Both applications and the M1–M5 backend are now integrated on `frontend-assembly`. See the [release status](../README.md#release-status) and [deployment checklist](DEPLOYMENT.md) for outstanding work.

## Phase 0 — Shared baseline (M1)

Before independent feature implementation, M1 maintains the canonical models in `server/src/models/`, documents API contracts and authentication conventions, and checks that all team members can run the starter project. Feature modules must reuse the shared IDs, statuses and error format. Shared-model changes require a reviewed contract update.

Backend routers share the canonical models and middleware. Backend tests use disposable replica sets; development deployment, live provider configuration and cross-application behavior require environment verification.

## Phase 1 — Backend first

Phase 1 established the shared backend contracts and database tests used by both portals.

### M1 — Shared foundation and authentication

- Branch: `feature/m1-foundation`.
- Backend: `server/src/modules/auth/`, `server/src/models/`, `server/src/shared/`, configuration and API/schema documentation.
- Complete/verify register and login for both roles, JWT checks, backend role authorization, ownership-sensitive shared guards, local setup and error handling.
- Document Auth APIs; coordinate reviews and backend integration.
- Do not implement other members' event, booking or feedback business APIs.

### M2 — Organizer events, ticket types and QR adapter

- Branch: `feature/m2-organizer`.
- Backend: `server/src/modules/events/`; QR-specific backend code belongs to M2 in an agreed isolated service/module.
- Implement owned Event create/edit/cancel, organizer events list and TicketType create operations.
- Only the event owner can update/cancel. Ticket-type name, price and capacity must be valid; changing capacity must not violate live allocations, including simultaneous booking attempts.
- **QR bonus** — M2 signs and resolves M4-issued ticket references and owns the Organizer scanner. M4 displays the shared QR component on Attendee tickets and performs the final check-in decision on the backend.
- Document Events/Ticket Types/QR APIs and coordinate the team's API documentation.
- Do not issue Bookings or Tickets, change stock counters, decide a ticket's used state or implement M5 flags.

### M3 — Attendee event discovery

- Branch: `feature/m3-attendee`.
- Backend: `server/src/modules/discovery/`.
- Implement event listing, event details, keyword search, category and date filtering using shared Event and TicketType models.
- Display prices, event status and ticket-type availability; do not assume displayed stock guarantees successful checkout.
- Read events and ticket types managed by M2. M4 owns booking business logic and M5 owns feedback endpoints.
- Document Discovery APIs.

### M4 — Booking, inventory, tickets and check-in backend

- Branch: `feature/m4-booking` (**the actual existing GitHub branch name**).
- Backend: `server/src/modules/booking/`.
- Implement simulated checkout, Booking/Ticket issuance, protected inventory updates, attendee booking history/cancellation, organizer booking/attendee list, and one-time check-in.
- Both manual and QR check-in call `POST /api/tickets/check-in` using a ticket-specific `ticketCode`. M4 enforces event ownership, event/booking validity, ticket association and used status; M4 does **not** build QR images or scanners.
- Enforce the no-overbooking rule under simultaneous requests with database-safe transactions/conditional updates, and coordinate event cancellation/capacity changes with M2.
- Test stock restoration exactly once and invalid, duplicate, cancelled and unauthorized check-in requests.
- Document Booking/Check-in APIs.

### M5 — Ratings, comments, flags and AI

- Branch: `feature/m5-feedback-ai`.
- Backend: `server/src/modules/feedback-ai/`.
- Implement create/get ratings, create/get comments, attendee reports of organizers, organizer no-show reports, and event-comment AI summary.
- Attendee reasons: `cancelled_without_notice`, `misrepresented_event` (record allegations; no automatic verdict). Organizer `no_show` requires own uncancelled event, a genuine non-cancelled attendee booking, the event to have started, and **no used tickets across any non-cancelled booking for that attendee/event**.
- AI summary uses comments of the requested event only; no-comments and provider-error states must be handled. Provider API keys remain on the backend.
- Document Feedback/AI APIs.

## Phase 2 — Frontend after backend sign-off

| Member | UI responsibilities |
|---|---|
| M1 | Registration, login, role-based access and session handling in both applications; coordinate final integration |
| M2 | Organizer application: event management, ticket-type forms, attendee/booking lists, **manual Mark as Used** and QR scanner |
| M3 | Attendee application: event discovery, event details, search, date/category filters, ticket selection, booking creation and mock checkout |
| M4 | Attendee booking experience: My Bookings, Booking Details, cancellation, My Tickets and QR Display; provide booking/check-in integration help and tests |
| M5 | Reusable attendee ratings/comments/AI summary and both flagging UIs, mounted in M2/M3-owned screens |

## GitHub workflow

1. Use the **existing branches** above; do not recreate or rename them. In particular, use `feature/m4-booking`, not the older name found in historical plans.
2. Work in assigned modules. Avoid modifying another member's implementation or M1's canonical shared files without a documented agreement.
3. Push changes only to the member's feature branch and open a reviewed PR targeting `integration` (not `main`). Include actual tests and any dependency/contract issues.
4. M1 maintains the shared contract and coordinates the merge after review. The integrated backend must pass permission, data consistency and simultaneous-last-ticket tests before frontend work begins.
5. Once the UI modules are integrated, perform end-to-end tests, complete the deliverables and merge the reviewed release into `main`. M1 coordinates public deployment of both apps at the end.
6. Never commit `.env`, access tokens, MongoDB credentials, AI keys or production data.

## Dependency-aware integration order

1. M1 authentication and canonical models.
2. M2 Event and TicketType backend.
3. M3 event discovery backend.
4. M4 booking/inventory/ticket issuance and mandatory check-in backend.
5. M2 QR adapter integration tested against real issued ticket references.
6. M5 ratings/comments/flagging/AI backend.
7. Frontend integration by M1–M5, including M4 booking management and individual ticket display.
8. End-to-end QA, documentation, individual contribution records, reviewed main merge, and deployment.

## Required acceptance coverage

Both roles can register/login. Organizers can create, edit and cancel events, define ticket types, view bookings/attendees, manually check in, and flag no-shows. Attendees can browse/search/filter, book with simulated checkout, view/cancel bookings, rate/comment, flag organizers and request AI summaries of event comments. Race tests prove stock cannot oversell. QR check-in and publicly accessible deployment are the selected bonuses. No real payment, message service or other extra product feature is in scope.
