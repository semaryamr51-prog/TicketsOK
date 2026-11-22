# Tickets OK

**Web Development — Fall 2026 | Event Ticketing Platform (Project Idea 2)**

Tickets OK is an event ticketing platform built around two separate web applications: **Tickets OK Organizer** and **Tickets OK Attendee**. Both applications use a shared backend and MongoDB database.

Organizers create and manage events, configure ticket types, review bookings and attendees, check in ticket holders, and report no-shows. Attendees browse events, reserve tickets, manage their bookings, rate and comment on events, and report organizers. Attendees can also request a generative AI summary of comments for a selected event.

Checkout is simulated; there is no real payment gateway. The backend must prevent ticket sales from exceeding an organizer's defined capacity, including when booking requests arrive simultaneously.

## Technology stack

| Layer | Technology |
| --- | --- |
| Organizer web application | React + Vite |
| Attendee web application | React + Vite |
| Shared backend | Node.js + Express |
| Database | MongoDB + Mongoose |
| Authentication | JWT, password hashing, role-based authorization |
| API documentation | OpenAPI 3.0 |

## Project requirements

### Organizer application

- Register and log in as an organizer.
- Create events with a title, description, category, date and time, venue, and image.
- Define ticket types with a name, price, and quantity.
- Edit and cancel owned events.
- View each event's bookings and attendee list.
- Check in attendees by marking individual tickets as used, without requiring QR scanning.
- Flag attendees who booked an event but did not show up.

### Attendee application

- Register and log in as an attendee.
- Browse the events page and open event details.
- Search for events and filter by category and date.
- Book tickets using simulated checkout.
- View and cancel eligible bookings.
- Rate events and submit comments.
- Flag organizers for cancelling events without notice or misrepresenting events.
- Request a generative AI summary based on comments for the selected event.

**Required backend rule:** Ticket capacity must remain correct under concurrent booking requests.

**Selected bonus features:** Unique-ticket QR-code check-in (+5%) and public deployment (+5%). QR scanning is an additional check-in method, not a replacement for mandatory manual check-in.

## Development workflow

Development is organized into two phases. All five members complete and test their backend responsibilities first. After backend integration and verification, the assigned frontend work begins. M4 provides backend integration support during the frontend phase rather than developing a separate UI.

### Phase 1 — Backend responsibilities

| Member | Existing branch | Responsibilities |
| --- | --- | --- |
| **M1 — Foundation and authentication** | `feature/m1-foundation` | Shared database architecture and canonical models; schema diagram; API contracts; organizer/attendee registration and login; JWT authentication; role authorization; shared middleware and error handling; backend integration coordination. |
| **M2 — Organizer and QR** | `feature/m2-organizer` | Organizer event creation, editing and cancellation; ticket-type configuration; QR payload generation and verification for tickets issued by M4; QR integration interface. |
| **M3 — Event discovery** | `feature/m3-attendee` | Event listing, details, keyword search, category filtering, and date filtering. |
| **M4 — Booking, inventory and check-in** | `feature/m4-booking-qr` | Booking and simulated checkout; inventory protection; unique ticket issuance; booking history and cancellation; organizer booking/attendee data; authoritative ticket validation and one-time check-in API. No QR generation or scanning. |
| **M5 — Feedback and AI** | `feature/m5-feedback-ai` | Event ratings and comments; attendee-to-organizer and organizer-to-attendee flags; no-show eligibility; event-specific AI comment summaries. |

M1 owns the shared database models and common API contracts. M2–M5 implement their assigned business endpoints using those contracts. A change to shared models or API responses must be agreed on and documented before dependent modules are updated.

### Phase 2 — Frontend responsibilities

| Member | Responsibilities |
| --- | --- |
| **M1** | Registration and login interfaces for both applications, session/role integration, and final integration and deployment coordination. |
| **M2** | Organizer application: event management, ticket-type forms, booking/attendee lists, mandatory manual check-in controls, QR scanner, and reusable QR display component for issued tickets. |
| **M3** | Attendee application: event browsing, search and filters, ticket selection, booking, simulated checkout, My Bookings, cancellation, and the host screen for M2's QR display component. |
| **M4** | No independent frontend module. Supports M2 and M3 with booking/check-in API contracts, test data, troubleshooting, and integration testing. |
| **M5** | Reusable ratings, comments, organizer/attendee flagging, and AI summary interfaces, integrated into the appropriate application screens. |

M2 owns QR generation, verification, scanner and display functionality. M4 issues the underlying ticket records and makes the final check-in decision. M3 displays M2's QR component in the Attendee application. The existing M4 branch name remains unchanged.

## Shared backend rules

### Booking and inventory

- Each booking selects one ticket type and a positive whole-number quantity; different ticket types can be booked separately.
- A successful simulated checkout creates one confirmed booking and one unique ticket record per reserved ticket.
- M4 checks event status, ticket type, requested quantity, and available capacity on the backend.
- Inventory deduction, booking creation, and ticket issuance must succeed or fail together using appropriate database transaction or atomic operations.
- Simultaneous requests must never oversell capacity. Failed requests must not leave incomplete bookings, orphan tickets, or incorrect inventory.
- M2 must not reduce ticket-type capacity below currently allocated tickets. Capacity edits must remain safe alongside bookings.

### Booking and event cancellation

- Only the attendee who owns a confirmed booking can cancel it, provided no ticket in that booking has been checked in.
- Attendee cancellation is not allowed after the event starts, except that an organizer-cancelled event's unusable booking may be explicitly cancelled for record cleanup.
- Cancellation restores reserved inventory exactly once and makes associated tickets invalid. Repeated cancellation must not restore inventory again.
- Only an event's organizer can edit or cancel that event. Cancelled events cannot accept new bookings or check-ins, and previous bookings remain visible in history.
- Event cancellation and simultaneous checkout must be coordinated at the database level. If cancellation completes first, checkout fails; if checkout completes first, subsequent cancellation makes the issued tickets unusable.

### Manual check-in and QR bonus

- **Manual check-in is mandatory.** M2 provides a **Mark as Used** action in the Organizer application's attendee/ticket list.
- M4 checks event ownership, event and booking status, ticket identity and unused state before marking a ticket used. Repeated or simultaneous check-in attempts cannot use a ticket twice.
- **QR check-in is optional bonus functionality.** M2 encodes a secure, verifiable reference to each M4-issued ticket, provides the QR display component, and implements the scanner/verification adapter.
- M3 hosts the reusable QR display component in the Attendee application. QR payloads must not expose attendee credentials.
- Both manual and QR check-in use M4's authoritative check-in operation. A QR scan is successful only after that operation confirms the ticket was marked as used.

### Ratings, comments and flags

- M5 provides submission and retrieval APIs for event ratings and comments, with validation and correct event/attendee references.
- Attendees may report an organizer using `cancelled_without_notice` or `misrepresented_event`, with a reason and explanation. These are attendee-reported concerns, not automatically verified findings.
- Only the event's organizer may flag an attendee as a no-show. The event and relevant booking must not be cancelled, and the event must have finished (or passed the agreed grace period if no end time is available).
- No-show eligibility checks **all non-cancelled bookings for that attendee at the event**. If any associated ticket has been checked in, the attendee is not a no-show. The grace period is an agreed configuration value, not a duration specified in the assignment.

### AI comment summaries

- M5 summarizes stored comments belonging only to the event requested by the attendee.
- Events with no comments return an appropriate empty state; AI service failures return a controlled error.
- Provider credentials remain on the backend and are never included in frontend code.

### Authorization

All protected actions enforce user role and record ownership on the backend. In particular, organizers cannot manage other organizers' events or attendee lists, and attendees cannot cancel another attendee's booking. Hiding a button in the frontend is not a substitute for backend authorization.

## Shared API ownership

The routes below are the agreed implementation plan; documented routes are not necessarily implemented in the starter repository. Exact QR service paths and request/response formats are maintained in the shared API contract.

| Owner | Endpoint | Purpose |
| --- | --- | --- |
| M1 | `POST /api/auth/register` | Register an organizer or attendee. |
| M1 | `POST /api/auth/login` | Log in. |
| M1 | `GET /api/auth/me` | Retrieve authenticated user information (included in the current foundation). |
| M2 | `POST /api/events` | Create an event. |
| M2 | `PATCH /api/events/:id` | Edit an owned event. |
| M2 | `PATCH /api/events/:id/cancel` | Cancel an owned event. |
| M2 | `POST /api/events/:id/ticket-types` | Define event ticket types. |
| M3 | `GET /api/events` | List, search, and filter events. |
| M3 | `GET /api/events/:id` | Retrieve event details. |
| M4 | `POST /api/bookings` | Complete simulated checkout. |
| M4 | `GET /api/bookings/my` | Retrieve the attendee's bookings. |
| M4 | `PATCH /api/bookings/:id/cancel` | Cancel an eligible booking. |
| M4 | `GET /api/organizer/events/:eventId/bookings` | Retrieve an owned event's bookings and attendee information. |
| M4 | `POST /api/tickets/check-in` | Validate and mark a ticket used for manual or QR check-in. |
| M5 | `GET /api/events/:id/ratings` / `POST /api/events/:id/ratings` | Retrieve and submit event ratings. |
| M5 | `GET /api/events/:id/comments` / `POST /api/events/:id/comments` | Retrieve and submit event comments. |
| M5 | `POST /api/flags` | Submit an attendee or organizer flag. |
| M5 | `GET /api/events/:id/comments/summary` | Request an event-comment summary. |

M2's QR generation and verification adapter and any supporting organizer event-list route are finalized in the API documentation before the dependent modules are integrated.

## Repository structure

The repository contains two React applications, a shared Express server, and project documentation. The module folders for M2–M5 are present in the starter repository but their feature implementations are still assigned for development.

```text
apps/
  organizer-web/              Organizer application (M1 authentication; M2 organizer/QR UI; M5 flags)
  attendee-web/               Attendee application (M1 authentication; M3 discovery/booking UI; M2 QR display; M5 feedback)
server/
  src/models/                 Canonical MongoDB models (M1)
  src/modules/auth/           Authentication (M1)
  src/modules/events/         Organizer events and ticket types (M2)
  src/modules/discovery/      Event discovery (M3)
  src/modules/booking/        Booking, inventory, tickets and check-in (M4)
  src/modules/feedback-ai/    Ratings, comments, flags and summaries (M5)
  src/shared/                 Shared authorization, validation and errors (M1)
docs/
  database-schema/            Schema diagram and data rules
  api-contract/               OpenAPI specification, examples and endpoint ownership
  TEAM_START.md               Team development handoff
fixtures/                     Sample cross-module API responses
```

QR-specific backend services and reusable UI components will be added under M2 ownership using the paths agreed during implementation. Shared application entry points are connected during integration.

## Current development status

The starter repository includes the shared foundation and initial authentication code. The following status refers to the inspected repository baseline, not a claim that all planned features have been completed.

| Area | Status |
| --- | --- |
| Shared database models and schema diagram | Present in the repository. |
| Authentication APIs, JWT middleware and role-based checks | Code present; live MongoDB integration and full permission tests require verification. |
| Organizer and Attendee authentication screens | Initial screens present. |
| OpenAPI contract and request/response examples | Present; must be kept synchronized with the approved ownership and final APIs. |
| M2 event management and QR functionality | Assigned for implementation. |
| M3 event discovery and attendee booking UI | Assigned for implementation. |
| M4 booking, capacity protection, cancellation and check-in | Assigned for implementation. |
| M5 ratings, comments, flags and AI summaries | Assigned for implementation. |
| Full application integration and public deployment | Planned after module completion and testing. |

## Local development

**Prerequisites:** Node.js 22 or newer, npm, Git, and a configured MongoDB Atlas development database.

From the repository root, install dependencies and create local configuration files:

```bash
npm install
cp server/.env.example server/.env
cp apps/organizer-web/.env.example apps/organizer-web/.env
cp apps/attendee-web/.env.example apps/attendee-web/.env
```

Set `MONGODB_URI` and a private, securely generated `JWT_SECRET` in `server/.env`. Never commit actual credentials, access tokens, or `.env` files.

Start the API and both applications:

```bash
npm run dev
```

| Service | Local address |
| --- | --- |
| Organizer application | http://localhost:5173 |
| Attendee application | http://localhost:5174 |
| API health endpoint | http://localhost:4000/api/health |

To seed development-only sample data, use `npm run seed -w server` against a development database. Do not run the demonstration seed script against production data.

To run the available automated checks:

```bash
npm test
npm run build
```

These commands do not establish that the complete booking, authorization, QR, or cross-application flows work. Those cases must be tested with the relevant integrated modules and database. See [START_HERE.md](START_HERE.md) for more setup information.

## GitHub workflow and integration

All five existing feature branch names remain in use. Each member works in their assigned modules and opens a reviewed pull request to `integration`. The team tests integrated changes before promoting the final version to `main`. Direct feature pushes to `main` are not part of the agreed workflow.

**Backend integration order:**

1. M1 shared foundation, authentication, models and API contracts.
2. M2 event management and ticket-type backend.
3. M3 event discovery backend.
4. M4 booking, inventory, ticket issuance, cancellation and check-in backend.
5. M2 QR adapter tested against real ticket IDs issued by M4.
6. M5 ratings, comments, flagging and AI backend.
7. Frontend work by M1, M2, M3 and M5, with API/integration support from M4.
8. End-to-end tests, documentation, contribution records and final reviewed merge.
9. Public deployment of both applications, coordinated by M1.

M2 can develop QR handling using sample ticket records during the backend phase, but final QR check-in verification depends on M4's issued tickets. Changes to shared IDs, status values, permissions, models or API responses must be documented and communicated to affected members.

## Testing and submission

Integration testing covers registration/login, role permissions, event and ticket-type management, event discovery, simulated checkout, capacity under simultaneous requests, booking cancellation and inventory restoration, event cancellation, mandatory manual check-in, QR check-in, ratings/comments, both directions of flagging, and event-specific AI summaries. Tests also verify that both independently runnable applications work together after deployment.

The required submission materials are:

- GitHub codebase and identifiable member contributions.
- Database schema diagram.
- API documentation using Swagger, Postman or an equivalent tool.
- An accurate description of each member's work, which the member can explain during the project discussion.

## Documentation

- [Development setup](START_HERE.md)
- [GitHub setup](GITHUB_SETUP.md)
- [Database schema and design rules](docs/database-schema/ERD.md)
- [Database schema diagram](docs/database-schema/database-schema.png)
- [OpenAPI specification](docs/api-contract/openapi.yaml)
- [API request and response examples](docs/api-contract/EXAMPLES.md)
- [Endpoint ownership](docs/api-contract/ENDPOINT-OWNERS.md)
- [Team development handoff](docs/TEAM_START.md)

The README, API specification, ownership documents and module-level documentation should reflect the same final responsibilities as implementation proceeds.
