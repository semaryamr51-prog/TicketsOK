# Attendee Event Discovery UI — M3

Phase 2 owner: **M3**, branch `feature/m3-attendee`.

Build the Attendee events page, search, category/date filters and event details using the M3 read API. Display organizer-defined ticket types, prices, available quantity as informational data, and event cancellation state.

Host M3's booking UI, M5's ratings/comments/AI/organizer-flag components and M2's ticket QR display in the appropriate screens. M4 handles the booking backend and final inventory checks; frontend availability is not authoritative.

## Route handoff for M1

M3 does not change `App.jsx` or the shared auth files. Mount the M3 pages inside the attendee app's single `BrowserRouter`, next to the existing routes:

```jsx
import M3Routes from './features/discovery/M3Routes.jsx';

<Route path="/events/*" element={<M3Routes />} />
```

This gives `/events`, `/events/:eventId` and `/events/:eventId/checkout`. After a confirmed booking, checkout navigates to `/bookings/:bookingId` (M4). Event Details shows the M5 feedback widget with `<EventFeedback eventId={event.id} organizerId={event.organizerId} />`, so `feedback-ai-frontend` must be merged into `frontend-integration` before this branch.

Requires `react-router-dom` (listed in `apps/attendee-web/package.json`; run `npm install`).

## Tests

`npm test -w apps/attendee-web` runs `discovery-checkout.test.js` (12 tests). `test-env.mjs` lets Node load the shared Vite code without changing it.
