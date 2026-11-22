# Team handoff — start independently from the approved M1 baseline

## Shared rules (ALL FIVE)

1. Clone the EXISTING GitHub repository and use your already-created branch; merge the new approved `main` baseline into that branch before coding.
2. Read `README.md`, `docs/database-schema/ERD.md`, and `docs/api-contract/openapi.yaml` before coding.
3. Work only in your owned feature folders and APIs. Do not change the canonical models without a documented discussion/issue approved by M1.
4. Test your own module using `fixtures/mock-api.json` when another module's real endpoint is not ready.
5. PR into `integration` (not `main`), include screenshots, backend requests, tests and clear ownership claims.
6. Never commit `.env`, API keys, passwords or private test user data.

## M1 — foundation, authentication, final deployment

**Already provided:** canonical models, M1 auth backend and basic auth UI, docs, shells, MongoDB Atlas setup. M1 reviews all schema/contract changes, tests cross-module roles and later integrates the five modules. The production deployment is a final-phase bonus, not a first-week blocker.

**M1 still must:** confirm field conventions with M2/M4, run real DB auth tests, review PRs, coordinate integration and deployment.

## M2 — Organizer app / events

- Branch: `feature/m2-organizer`.
- UI folder: `apps/organizer-web/src/features/events/`.
- API folder: `server/src/modules/events/`.
- Models to reuse: `User`, `Event`, `TicketType`.
- Routes: create/edit/cancel event; define ticket types; list own events. M4 supplies GET organizer event bookings.
- Guard every mutation with `authenticate` and `requireRole('organizer')`, then verify `Event.organizerId===req.user.id` for updates.
- Return exact documented fields. Do NOT implement ticket stock decrement, Booking/Ticket issuing, check-in or flags.
- For bookings screen: use `fixtures/mock-api.json` until M4 endpoint is ready; expose a reusable organizer attendee-list container.

## M3 — Attendee app / discovery

- Branch: `feature/m3-attendee`.
- UI folder: `apps/attendee-web/src/features/discovery/`.
- API folder: `server/src/modules/discovery/`.
- Reuse `Event` and `TicketType` canonical models.
- Endpoints: GET published events with search/category/date filters; GET event details + ticket types.
- Show a clear no-results state and a cancelled-event badge when necessary. Use mock fixtures until M2 creates real events.
- Export event list/details components. Leave slots for M4 booking and M5 feedback.

## M4 — Bookings, simulated checkout, tickets/check-in QR

- Branch: `feature/m4-booking-qr`.
- API folder: `server/src/modules/booking/`.
- UI folders: `apps/attendee-web/src/features/booking/`, `apps/organizer-web/src/features/checkin/`.
- Read `docs/database-schema/ERD.md` booking invariants **before** coding.
- Implement POST /api/bookings, GET /api/bookings/my, PATCH /api/bookings/{bookingId}/cancel, POST /api/tickets/check-in, GET organizer event bookings. Validate every authenticated user's role and event ownership.
- Use a MongoDB **transaction** and a conditional atomic `TicketType` update (soldCount + requested <= capacity) for stock. Confirm event is published in the same transaction; mitigate concurrent cancellation vs booking. Create one Ticket per quantity.
- Cancellation decrements stock once only; cancel/void valid tickets; checked-in tickets never pass second check-in.
- Generate random unique ticketCode via `crypto.randomBytes`. QR must not contain PII.
- At least one concurrency test: two parallel bookings for the final ticket; one must reject and soldCount <= capacity.

## M5 — ratings, comments, flags, event-specific AI summary

- Branch: `feature/m5-feedback-ai`.
- API folder: `server/src/modules/feedback-ai/`.
- UI folders: `apps/attendee-web/src/features/feedback/`, `apps/organizer-web/src/features/flagging/`.
- Use `Event`, `Booking`, `Ticket`, `Rating`, `Comment`, `Flag` canonical models.
- One rating per attendee per event (schema unique index). Comments stored per event.
- Attendee flag reasons: cancelled_without_notice, misrepresented_event; organizer no-show flag: past event, confirmed booking, no ticket used, organizer owns event.
- AI summary MUST read comments only from the **requested event** and be returned as `Summary` contract. No summaries from global event info. Do not commit provider credentials.
- Export isolated UI components for integration into both apps.

## Final integration sequence

1. M1 auth + shared server/models;
2. M2 events and ticket types;
3. M3 discovery against M2's events;
4. M4 booking/cancel/inventory/check-in;
5. M5 feedback/flags/AI;
6. Full cross-module and role tests; review and merge into main;
7. M1 deploys two public apps and shared backend.

Cross-module contract change? Create GitHub Issue listing current/new field and impacted members. M1 updates the OpenAPI schema after approval; then affected members update code.
