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
| API documentation | Postman |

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

Phase 1 covers the backend modules; Phase 2 covers the frontend. Integrated backend work is maintained on `integration` and is not automatically present in `main`. M1, M2, M3 and M5 own frontend features. M4 has no frontend assignment.

### Phase 1 — Backend responsibilities

| Member | Existing branch | Responsibilities |
| --- | --- | --- |
| **M1 — Foundation and authentication** | `feature/m1-foundation` | Shared database architecture and canonical models; schema diagram; organizer/attendee registration and login; JWT authentication; role authorization; shared middleware and error handling; backend integration coordination. |
| **M2 — Organizer and QR** | `feature/m2-organizer` | Organizer event creation, editing and cancellation; ticket-type configuration; QR payload generation and verification for tickets issued by M4; QR integration interface. |
| **M3 — Event discovery** | `feature/m3-attendee` | Event listing, details, keyword search, category filtering, and date filtering. |
| **M4 — Booking, inventory and check-in** | `feature/m4-booking-qr` | Booking and simulated checkout; inventory protection; unique ticket issuance; booking history and cancellation; organizer booking/attendee data; authoritative ticket validation and one-time check-in API. No QR generation or scanning. |
| **M5 — Feedback and AI** | `feature/m5-feedback-ai` | Event ratings and comments; attendee-to-organizer and organizer-to-attendee flags; no-show eligibility; event-specific AI comment summaries. |

M1 owns shared database models, authentication and cross-module integration. M2–M5 own their respective business endpoints. API documentation responsibilities are assigned separately below; changes affecting shared models or API behavior require coordination and testing.

### Phase 2 — Frontend responsibilities

| Member | Responsibilities |
| --- | --- |
| **M1 — Authentication and integration** | Implement registration, login, logout, JWT session handling, and role-protected routes in both applications. Maintain the shared frontend theme and common API integration. Coordinate final integration, end-to-end verification and deployment. |
| **M2 — Organizer application and QR** | Implement and test organizer event management, ticket types, booking and attendee lists, manual and QR check-in, the QR scanner, and a reusable ticket QR component. Independently integrate the relevant M4 backend APIs, and host M5 organizer-side interfaces. |
| **M3 — Attendee application and booking** | Implement and test event discovery, search, filters, event details, ticket selection, booking, mock checkout, My Bookings, ticket display and cancellation. Independently integrate M4 booking APIs and host the QR and M5 attendee-side components. |
| **M4 — Backend documentation only** | No frontend implementation, frontend integration, support, UI testing or troubleshooting. Document the booking, inventory and check-in APIs implemented in Phase 1. |
| **M5 — Feedback and AI interfaces** | Implement and test ratings, comments, attendee and organizer flags, no-show interfaces and event-specific AI comment summaries. Integrate the relevant backend endpoints and provide components to M2 and M3. |

Each UI owner is responsible for their own API integration, validation, loading and error states, and tests. M2 and M3 independently integrate and test M4's existing booking and check-in endpoints. M1 coordinates the final integration without taking over other members' modules.

### API documentation

The team prepares **Postman API documentation** for the implemented backend routes and verified HTTP responses. Each collection must specify methods, paths, parameters, request bodies, authorization and roles, and examples of successful and error responses. Real access tokens, secrets and credentials must not be committed.

| Member | API documentation ownership |
| --- | --- |
| **M1 — Authentication** | Registration, login, current-user endpoint (`GET /api/auth/me`), JWT Bearer authentication, role permissions, and authentication responses. |
| **M2 — Events and QR** | Organizer event management, ticket types, QR generation and verification, and compilation of the final combined Postman collection. |
| **M3 — Event discovery** | Public event listing and details, search, category filters, and date filters. |
| **M4 — Booking and check-in** | Booking and mock checkout, inventory safeguards, booking history and cancellation, organizer booking and attendee lists, and manual/QR check-in APIs. |
| **M5 — Feedback and AI** | Ratings, comments, organizer/attendee flags, no-show reporting, and comment-summary APIs. |

M2 consolidates the collections and checks coverage and duplicates. M1 documents authentication APIs only and is not responsible for compiling or coordinating the overall API documentation. 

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
- Only the event's organizer may flag an attendee as a no-show after the event's start time. The event and relevant booking must not be cancelled.
- No-show eligibility checks **all non-cancelled bookings for that attendee at the event**. If any associated ticket has been checked in, the attendee is not a no-show. 

### AI comment summaries

- M5 summarizes stored comments belonging only to the event requested by the attendee.
- Events with no comments return an appropriate empty state; AI service failures return a controlled error.
- Provider credentials remain on the backend and are never included in frontend code.

### Authorization

All protected actions enforce user role and record ownership on the backend. In particular, organizers cannot manage other organizers' events or attendee lists, and attendees cannot cancel another attendee's booking. Hiding a button in the frontend is not a substitute for backend authorization.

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

Feature work is developed in the existing feature branches and integrated through `integration` after review. The `main` branch remains separate; unfinished backend or frontend changes are not promoted to `main` through documentation updates.

M1 maintains shared authentication, frontend foundations, final integration and deployment. M2 owns the Organizer application and QR interfaces. M3 owns the Attendee application and booking UI. M5 owns feedback and AI interfaces. M4 has no frontend responsibilities. Each member owns the testing and integration of their assigned UI components.

All five members prepare their assigned Postman API documentation; M2 compiles the final collection. Shared model, authorization and API behavior changes must be communicated and tested across the affected modules.

## Testing and submission

Integration testing covers registration/login, role permissions, event and ticket-type management, event discovery, simulated checkout, capacity under simultaneous requests, booking cancellation and inventory restoration, event cancellation, mandatory manual check-in, QR check-in, ratings/comments, both directions of flagging, and event-specific AI summaries. Tests also verify that both independently runnable applications work together after deployment.

The required submission materials are:

- GitHub codebase and identifiable member contributions.
- Database schema diagram.
- Postman API documentation maintained by M1–M5 and consolidated by M2.
- An accurate description of each member's work, which the member can explain during the project discussion.

## Documentation

- [Development setup](START_HERE.md)
- [GitHub setup](GITHUB_SETUP.md)
- [Database schema and design rules](docs/database-schema/ERD.md)
- [Database schema diagram](docs/database-schema/database-schema.png)
- [Team development handoff](docs/TEAM_START.md)
