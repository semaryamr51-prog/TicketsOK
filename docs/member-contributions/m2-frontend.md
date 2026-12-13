# M2 frontend: organizer app, check-in and QR

## Install (on top of the latest frontend-integration)
Do not copy a lockfile from a zip. Let npm update the lockfile that is already in the repository:
```
npm install
npm install qrcode.react jsqr -w apps/organizer-web
npm install -D jsdom -w apps/organizer-web
npm install qrcode.react -w apps/attendee-web
npm pkg set scripts.test="node --test test/*.test.js test/ui/*.test.js" -w apps/organizer-web
```
`qrcode.react` is declared in both apps because the shared TicketQR component is rendered by the attendee app too.

## Run
```
npm run dev -w apps/organizer-web
npm test -w apps/organizer-web
npm run build -w apps/organizer-web
npm run build -w apps/attendee-web
```
The organizer app needs the API running on the URL in `VITE_API_BASE_URL` (default http://localhost:4000). Sign in with an organizer account.

## Screens (hash routes)
| Route | Screen |
|---|---|
| `#/events` | My events: only the signed-in organizer's events, status filter, empty state |
| `#/events/new` | Create event: six required fields, client validation, ISO date with Z |
| `#/events/:id` | Manage event: details, ticket types (add, edit), cancel with confirmation |
| `#/events/:id/edit` | Edit event: sends only the fields that changed |
| `#/events/:id/bookings` | Bookings and attendees, per-ticket status, Mark as Used |
| `#/scan` | QR scanner (camera) with a paste fallback |

## API calls used
- `GET /api/organizer/events`
- `POST /api/events`, `PATCH /api/events/:id`, `PATCH /api/events/:id/cancel`
- `POST /api/events/:id/ticket-types`, `PATCH /api/events/:id/ticket-types/:ticketTypeId`
- `GET /api/organizer/events/:eventId/bookings`
- `POST /api/tickets/check-in` with `{ ticketCode }` (same call for manual and QR check-in)
- `POST /api/qr/resolve` with `{ payload }`
- `GET /api/qr/tickets/:ticketCode` (inside TicketQR)

A QR scan is never shown as successful until `POST /api/tickets/check-in` succeeds.

## For M4: TicketQR component
```jsx
import TicketQR from '../../../shared/TicketQR.jsx';

<TicketQR ticketCode={ticket.ticketCode} size={176} onStatusChange={(status) => {}} />
```
- Props: `ticketCode` (required), `size` (pixels, default 176), `onStatusChange` (optional, receives `'ready'`, `'unavailable'` or `'error'`).
- It must be rendered inside `AuthProvider` as the attendee who owns the ticket. It fetches the signed payload itself and draws the QR.
- States: loading, ready (SVG QR), unavailable (409: used, cancelled, or event cancelled) and error with a retry button.
- Add no QR logic of your own. `qrcode.react` is installed through `apps/organizer-web`.

## For M5: flag attendee mount point
Create `apps/organizer-web/src/features/flagging/FlagAttendee.jsx` with a default export. The booking card mounts it automatically (nothing is rendered until the file exists) for every confirmed booking, with these props:
- `eventId`, `bookingId`, `attendeeId`, `attendeeName`, `eventStartsAt` (ISO string)

## For M3: categories
The event form offers: Music, Sports, Arts & Theater, Conferences, Festivals, Film, Technology, Food & Drink, Other. The category filter matches exactly, so use the same spelling in the attendee filters.

## For M1: optional one-line improvement
`apps/shared/api.js` drops `error.details` from the server response. Adding `details` to `ApiError` would let forms list every server-side validation issue; the organizer screens already display `error.details` when it is present.

## Tests
- `npm test -w apps/organizer-web` runs 12 tests:
  - 11 unit tests for prices, dates, form validation, check-in messages and routes (`test/lib.test.js`).
  - 1 UI test (`test/ui/ui.test.js`) that bundles the real screens, renders them in jsdom against a mocked API and runs 20 scenarios: events list, create and edit, ticket types, cancel, bookings, Mark as Used, scanner states, forged and wrong-event QR, and TicketQR.
- Real-device and real-database checks are listed in `m2-manual-test.md`. They have not been run yet.
