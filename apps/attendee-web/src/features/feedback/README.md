# Ratings, Comments, Organizer Flags and AI Summary UI — M5

Owner: **M5**. The widgets call the M5 backend themselves through the shared M1 session (`apps/shared/auth.jsx`), so they must be rendered inside `AuthApp` / `AuthProvider`.

## Usage

```jsx
import { EventFeedback } from '../feedback/index.js';

<EventFeedback eventId={event.id} organizerId={event.organizerId} />
```

`eventId` and `organizerId` are the event's real ids from the API.

## Exported widgets

| Widget | Props | What it does |
|---|---|---|
| `EventFeedback` | `eventId` (required), `organizerId`, `bookingId`, `showFlag` (default `true`) | All four widgets below in one block |
| `RatingsPanel` | `eventId`, `onChange` | Average and count; attendee picks 1-5 stars once |
| `CommentsPanel` | `eventId`, `onChange` | Comment list (newest first) and a 1-2000 character form |
| `CommentSummary` | `eventId` | "Summarize comments" button; loading, no-comments, error + retry |
| `FlagOrganizer` | `eventId`, `organizerId`, `bookingId` | Report organizer for `cancelled_without_notice` or `misrepresented_event`; explanation required |

Forms are shown only to signed-in attendees. Everything resets when `eventId` changes, so comments and summaries from different events are never mixed.

## Endpoints used

- `GET/POST /api/events/:eventId/ratings`
- `GET/POST /api/events/:eventId/comments`
- `GET /api/events/:eventId/comments/summary`
- `POST /api/flags`

The AI key stays on the server. No provider key or URL is used in frontend code or frontend `.env` files.

## Tests

`node --test apps/attendee-web/src/features/feedback/feedback.test.js` (no install needed).

API documentation: `docs/postman/M5-feedback-ai.postman_collection.json`.
